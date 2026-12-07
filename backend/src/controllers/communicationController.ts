import { NextFunction, Request, Response } from "express";
import twilio from "twilio";
import { query, withTransaction } from "../config/database";
import { env } from "../config/env";
import { AppError } from "../middleware/errorHandler";
import { recordAuditLog } from "../services/auditService";
import { upsertCustomer } from "../services/customerService";
import { sendTransactionalEmail } from "../services/emailService";
import { broadcastAdminEvent } from "../services/notificationService";
import { updateEntityStatus } from "../services/statusService";
import { getRequestHandlers, recordRequestHandler } from "../services/handlerService";
import { generateVoiceAccessToken } from "../services/twilioVoiceService";
import { sendWhatsAppMessage } from "../services/whatsappService";
import { runZohoImapSync } from "../services/zohoSyncService";
import { normalizePhone } from "../utils/references";
import { softDeleteByType } from "./trashController";

export async function listConversations(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const search = typeof req.query.search === "string" ? req.query.search.trim() : "";
    const channel = typeof req.query.channel === "string" ? req.query.channel.trim() : "";
    const status = typeof req.query.status === "string" ? req.query.status.trim() : "";
    const from = typeof req.query.from === "string" ? req.query.from.trim() : "";
    const to = typeof req.query.to === "string" ? req.query.to.trim() : "";

    const conditions: string[] = ["conv.deleted_at IS NULL"];
    const params: unknown[] = [];

    if (search) {
      params.push(`%${search}%`);
      conditions.push(
        `(c.full_name ILIKE $${params.length} OR c.email ILIKE $${params.length} OR c.phone ILIKE $${params.length} OR conv.subject ILIKE $${params.length} OR conv.last_message_preview ILIKE $${params.length} OR COALESCE(conv.reference_code, '') ILIKE $${params.length} OR COALESCE(q.reference_code, '') ILIKE $${params.length} OR COALESCE(b.reference_code, '') ILIKE $${params.length})`
      );
    }
    if (channel) {
      params.push(channel.split(",").map((s) => s.trim()).filter(Boolean));
      conditions.push(`conv.channel = ANY($${params.length}::text[])`);
    }
    if (status) {
      params.push(status.split(",").map((s) => s.trim()).filter(Boolean));
      conditions.push(`conv.status = ANY($${params.length}::text[])`);
    }
    if (from) {
      params.push(from);
      conditions.push(`conv.last_message_at >= $${params.length}::date`);
    }
    if (to) {
      params.push(to);
      conditions.push(`conv.last_message_at < ($${params.length}::date + INTERVAL '1 day')`);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";

    const convs = await query(
      `SELECT conv.*,
              c.full_name AS customer_name, c.email AS customer_email, c.phone AS customer_phone, c.whatsapp_number AS customer_whatsapp,
              q.reference_code AS quote_reference, q.status AS quote_status,
              b.reference_code AS booking_reference, b.status AS booking_status,
              a.full_name AS assigned_admin_name
       FROM public.conversations conv
       INNER JOIN public.customers c ON c.id = conv.customer_id
       LEFT JOIN public.quote_requests q ON q.id = conv.quote_request_id
       LEFT JOIN public.bookings b ON b.id = conv.booking_id
       LEFT JOIN public.administrators a ON a.id = conv.assigned_admin_id
       ${whereClause}
       ORDER BY conv.last_message_at DESC
       LIMIT 200`,
      params
    );

    res.json({ success: true, conversations: convs.rows });
  } catch (err) {
    next(err);
  }
}

export async function getConversationMessages(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const id = String(req.params.id);
    const convRes = await query(
      `SELECT conv.*, c.full_name AS customer_name, c.email AS customer_email,
              c.phone AS customer_phone, c.whatsapp_number AS customer_whatsapp, c.whatsapp_opt_in
       FROM public.conversations conv
       INNER JOIN public.customers c ON c.id = conv.customer_id
       WHERE conv.id = $1 AND conv.deleted_at IS NULL`,
      [id]
    );
    if (!convRes.rows[0]) throw new AppError("Conversation not found.", 404);

    // Mark unread count as 0 when opened
    if (convRes.rows[0].unread_count > 0 || convRes.rows[0].status === "unread") {
      await query(
        `UPDATE public.conversations
         SET unread_count = 0,
             status = CASE WHEN status = 'unread' THEN 'read' ELSE status END
         WHERE id = $1`,
        [id]
      );
      if (convRes.rows[0].status === "unread") {
        convRes.rows[0].status = "read";
      }
      convRes.rows[0].unread_count = 0;
    }

    const [msgsRes, notesRes, historyRes, handlers] = await Promise.all([
      query(
        `SELECT m.*, a.full_name AS sender_admin_name
         FROM public.messages m
         LEFT JOIN public.administrators a ON a.id = m.sender_admin_id
         WHERE m.conversation_id = $1
         ORDER BY m.sent_at ASC`,
        [id]
      ),
      query(
        `SELECT n.*, COALESCE(a.full_name, n.author_name_snapshot) AS author_name FROM public.internal_notes n
         LEFT JOIN public.administrators a ON a.id = n.author_admin_id
         WHERE n.record_type = 'conversation' AND n.record_id = $1
         ORDER BY n.created_at DESC`,
        [id]
      ),
      query(
        `SELECT * FROM public.status_history WHERE record_type = 'message' AND record_id = $1 ORDER BY created_at DESC`,
        [id]
      ),
      getRequestHandlers("conversation", id),
    ]);

    res.json({
      success: true,
      conversation: convRes.rows[0],
      messages: msgsRes.rows,
      internalNotes: notesRes.rows,
      statusHistory: historyRes.rows,
      handlers,
    });
  } catch (err) {
    next(err);
  }
}

export async function sendEmailReply(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { conversationId, customerId, toEmail, subject, bodyText } = req.body as {
      conversationId?: string;
      customerId?: string;
      toEmail?: string;
      subject?: string;
      bodyText: string;
    };

    if (!bodyText || !bodyText.trim()) throw new AppError("Email message body is required.", 400);
    const actor = req.admin!;

    let targetConvId = conversationId;
    let targetCustomerId = customerId;
    let targetEmail = toEmail;
    let threadId: string | null = null;
    let convSubject = subject?.trim() || "Message from Exclusive Cleaning Solutions";

    if (targetConvId) {
      const convRes = await query<{
        customer_id: string;
        email_thread_id: string | null;
        subject: string | null;
        customer_email: string | null;
      }>(
        `SELECT conv.customer_id, conv.email_thread_id, conv.subject, c.email AS customer_email
         FROM public.conversations conv
         INNER JOIN public.customers c ON c.id = conv.customer_id
         WHERE conv.id = $1`,
        [targetConvId]
      );
      if (!convRes.rows[0]) throw new AppError("Conversation not found.", 404);
      targetCustomerId = convRes.rows[0].customer_id;
      targetEmail = targetEmail || convRes.rows[0].customer_email || undefined;
      threadId = convRes.rows[0].email_thread_id;
      if (!subject && convRes.rows[0].subject) {
        convSubject = convRes.rows[0].subject.startsWith("Re:")
          ? convRes.rows[0].subject
          : `Re: ${convRes.rows[0].subject}`;
      }
    } else if (targetCustomerId) {
      const custRes = await query<{ email: string | null }>(`SELECT email FROM public.customers WHERE id = $1`, [
        targetCustomerId,
      ]);
      targetEmail = targetEmail || custRes.rows[0]?.email || undefined;
    } else if (targetEmail) {
      const cust = await upsertCustomer({
        fullName: targetEmail.split("@")[0],
        email: targetEmail,
        source: "email",
        createdByAdminId: actor.id,
      });
      targetCustomerId = cust.id;
    }

    if (!targetEmail || !targetCustomerId) {
      throw new AppError("Customer email address is required.", 400);
    }

    const emailRes = await sendTransactionalEmail({
      to: targetEmail,
      subject: convSubject,
      text: bodyText,
      inReplyTo: threadId,
      references: threadId ? [threadId] : undefined,
    });

    const saved = await withTransaction(async (client) => {
      if (!targetConvId) {
        const createdConv = await client.query<{ id: string }>(
          `INSERT INTO public.conversations (
            customer_id, channel, subject, status, assigned_admin_id, email_thread_id,
            last_message_preview, last_admin_reply_at
          ) VALUES ($1, 'email', $2, 'replied', $3, $4, $5, NOW())
          RETURNING id`,
          [targetCustomerId, convSubject, actor.id, emailRes.rfcMessageId, bodyText.slice(0, 180)]
        );
        targetConvId = createdConv.rows[0].id;
      }

      const msgRes = await client.query(
        `INSERT INTO public.messages (
          conversation_id, customer_id, channel, direction, sender_type, sender_admin_id,
          source_system, from_address, to_address, subject, body_text,
          external_message_id, in_reply_to_id, delivery_status, error_message
        ) VALUES ($1, $2, 'email', 'outbound', 'admin', $3, 'admin_dashboard', $4, $5, $6, $7, $8, $9, $10, $11)
        RETURNING *`,
        [
          targetConvId,
          targetCustomerId,
          actor.id,
          env.BUSINESS_EMAIL,
          targetEmail,
          convSubject,
          bodyText,
          emailRes.rfcMessageId,
          threadId,
          emailRes.sent ? (emailRes.deliveryMode === "local" ? "sent_local" : "sent") : "failed",
          emailRes.error || null,
        ]
      );

      await client.query(
        `UPDATE public.conversations
         SET status = 'replied', unread_count = 0, last_admin_reply_at = NOW(), last_message_at = NOW(),
             last_message_preview = $2, email_thread_id = COALESCE(email_thread_id, $3),
             last_handled_by_admin_id = $4, last_handled_by_name = $5, last_handled_at = NOW()
         WHERE id = $1`,
        [targetConvId, bodyText.slice(0, 180), emailRes.rfcMessageId, actor.id, actor.fullName]
      );

      await recordRequestHandler(
        {
          recordType: "conversation",
          recordId: targetConvId!,
          adminId: actor.id,
          adminName: actor.fullName,
          actionSummary: "Sent email reply",
        },
        client
      );

      return msgRes.rows[0];
    });

    await recordAuditLog({
      adminId: actor.id,
      actorEmail: actor.email,
      action: "email_sent",
      resourceType: "conversation",
      resourceId: targetConvId,
      details: { to: targetEmail, sent: emailRes.sent, error: emailRes.error },
      ipAddress: req.ip,
    });

    broadcastAdminEvent("message_sent", { conversationId: targetConvId });

    res.json({
      success: true,
      emailSent: emailRes.sent,
      deliveryMode: emailRes.deliveryMode,
      emailError: emailRes.error,
      conversationId: targetConvId,
      message: saved,
    });
  } catch (err) {
    next(err);
  }
}

export async function sendWhatsAppReply(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { customerId, conversationId, toNumber, bodyText, templateName, templateLanguage } = req.body as {
      customerId?: string;
      conversationId?: string;
      toNumber?: string;
      bodyText: string;
      templateName?: string;
      templateLanguage?: string;
    };

    if (!bodyText?.trim() && !templateName) {
      throw new AppError("Message text or WhatsApp template name is required.", 400);
    }

    const actor = req.admin!;
    let resolvedCustomerId = customerId;
    let resolvedPhone = toNumber;

    if (conversationId && (!resolvedCustomerId || !resolvedPhone)) {
      const convRes = await query<{ customer_id: string; phone: string | null; whatsapp_number: string | null }>(
        `SELECT conv.customer_id, c.phone, c.whatsapp_number
         FROM public.conversations conv INNER JOIN public.customers c ON c.id = conv.customer_id
         WHERE conv.id = $1`,
        [conversationId]
      );
      if (convRes.rows[0]) {
        resolvedCustomerId = resolvedCustomerId || convRes.rows[0].customer_id;
        resolvedPhone = resolvedPhone || convRes.rows[0].whatsapp_number || convRes.rows[0].phone || undefined;
      }
    } else if (resolvedCustomerId && !resolvedPhone) {
      const custRes = await query<{ phone: string | null; whatsapp_number: string | null }>(
        `SELECT phone, whatsapp_number FROM public.customers WHERE id = $1`,
        [resolvedCustomerId]
      );
      resolvedPhone = custRes.rows[0]?.whatsapp_number || custRes.rows[0]?.phone || undefined;
    } else if (!resolvedCustomerId && resolvedPhone) {
      const cust = await upsertCustomer({
        fullName: normalizePhone(resolvedPhone),
        phone: resolvedPhone,
        whatsappNumber: resolvedPhone,
        source: "whatsapp",
        createdByAdminId: actor.id,
      });
      resolvedCustomerId = cust.id;
    }

    if (!resolvedCustomerId || !resolvedPhone) {
      throw new AppError("Customer WhatsApp phone number is required.", 400);
    }

    const result = await sendWhatsAppMessage({
      customerId: resolvedCustomerId,
      toNumber: resolvedPhone,
      bodyText: bodyText || `[Template: ${templateName}]`,
      templateName,
      templateLanguage,
      adminId: actor.id,
      conversationId,
    });

    await recordAuditLog({
      adminId: actor.id,
      actorEmail: actor.email,
      action: "whatsapp_sent",
      resourceType: "conversation",
      resourceId: result.conversationId,
      details: { to: resolvedPhone, deliveryStatus: result.deliveryStatus, error: result.errorMessage },
      ipAddress: req.ip,
    });

    broadcastAdminEvent("whatsapp_sent", { conversationId: result.conversationId });
    res.json({ success: true, ...result });
  } catch (err) {
    next(err);
  }
}

export async function updateConversationStatus(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const id = String(req.params.id);
    const { status, reasonNote } = req.body as { status: string; reasonNote?: string };
    const actor = req.admin!;
    const result = await updateEntityStatus({
      recordType: "message",
      recordId: id,
      newStatus: status,
      changedByAdminId: actor.id,
      changedByLabel: actor.fullName,
      reasonNote,
    });
    await recordAuditLog({
      adminId: actor.id,
      actorEmail: actor.email,
      action: "conversation_status_changed",
      resourceType: "conversation",
      resourceId: id,
      details: result,
      ipAddress: req.ip,
    });
    res.json({ success: true, ...result });
  } catch (err) {
    next(err);
  }
}

export async function triggerZohoSync(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const syncResult = await runZohoImapSync();
    const stateRes = await query(`SELECT * FROM public.sync_state`);
    await recordAuditLog({
      adminId: req.admin!.id,
      actorEmail: req.admin!.email,
      action: "zoho_email_sync_triggered",
      resourceType: "integration",
      details: syncResult,
      ipAddress: req.ip,
    });
    res.json({ success: true, syncResult, syncState: stateRes.rows });
  } catch (err) {
    next(err);
  }
}

export async function getTwilioVoiceToken(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const tokenPayload = generateVoiceAccessToken(req.admin!.id, req.admin!.fullName);
    res.json({ success: true, ...tokenPayload });
  } catch (err) {
    next(err);
  }
}

export async function listCallLogs(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const customerId = typeof req.query.customerId === "string" ? req.query.customerId : null;
    const search = typeof req.query.search === "string" ? req.query.search.trim() : "";

    const conditions: string[] = ["conv.deleted_at IS NULL"];
    const params: unknown[] = [];

    if (customerId) {
      params.push(customerId);
      conditions.push(`cl.customer_id = $${params.length}`);
    }
    if (search) {
      params.push(`%${search}%`);
      conditions.push(
        `(c.full_name ILIKE $${params.length} OR cl.to_number ILIKE $${params.length} OR cl.from_number ILIKE $${params.length} OR cl.notes ILIKE $${params.length})`
      );
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";
    const result = await query(
      `SELECT cl.*, c.full_name AS customer_name, c.email AS customer_email,
              a.full_name AS admin_name, q.reference_code AS quote_reference, b.reference_code AS booking_reference
       FROM public.call_logs cl
       LEFT JOIN public.customers c ON c.id = cl.customer_id
       LEFT JOIN public.administrators a ON a.id = cl.admin_id
       LEFT JOIN public.quote_requests q ON q.id = cl.quote_request_id
       LEFT JOIN public.bookings b ON b.id = cl.booking_id
       ${whereClause}
       ORDER BY cl.started_at DESC
       LIMIT 200`,
      params
    );
    res.json({ success: true, calls: result.rows });
  } catch (err) {
    next(err);
  }
}

export async function createOrInitiateCallLog(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const {
      customerId,
      toNumber,
      quoteRequestId,
      bookingId,
      twilioCallSid,
      mode,
      outcome,
      notes,
      durationSeconds,
      recordingConsentConfirmed,
    } = req.body as {
      customerId?: string;
      toNumber: string;
      quoteRequestId?: string;
      bookingId?: string;
      twilioCallSid?: string;
      mode?: "browser_sdk" | "rest_bridge" | "manual_log";
      outcome?: string;
      notes?: string;
      durationSeconds?: number;
      recordingConsentConfirmed?: boolean;
    };

    if (!toNumber || !toNumber.trim()) {
      throw new AppError("Customer telephone number is required.", 400);
    }

    const actor = req.admin!;
    const normalizedTo = normalizePhone(toNumber);

    let resolvedCustomerId = customerId;
    if (!resolvedCustomerId) {
      const cust = await upsertCustomer({
        fullName: `Phone Contact ${normalizedTo}`,
        phone: normalizedTo,
        source: "phone",
        createdByAdminId: actor.id,
      });
      resolvedCustomerId = cust.id;
    }

    let callSid = twilioCallSid || null;
    let initialStatus = mode === "manual_log" ? "completed" : "initiated";

    if (mode === "rest_bridge" && env.TWILIO_ACCOUNT_SID && env.TWILIO_AUTH_TOKEN) {
      const client = twilio(env.TWILIO_ACCOUNT_SID, env.TWILIO_AUTH_TOKEN);
      const call = await client.calls.create({
        to: normalizedTo,
        from: env.TWILIO_VOICE_CALLER_ID,
        url: `${env.PUBLIC_BACKEND_URL.replace(/\/+$/, "")}/api/webhooks/twilio/voice-twiml?to=${encodeURIComponent(normalizedTo)}`,
        statusCallback: `${env.PUBLIC_BACKEND_URL.replace(/\/+$/, "")}/api/webhooks/twilio/voice-status`,
      });
      callSid = call.sid;
    }

    const logRes = await query(
      `INSERT INTO public.call_logs (
        customer_id, quote_request_id, booking_id, admin_id, direction,
        from_number, to_number, twilio_call_sid, status, duration_seconds,
        outcome, notes, recording_consent_confirmed, ended_at
      ) VALUES ($1, $2, $3, $4, 'outbound', $5, $6, $7, $8, $9, $10, $11, $12, $13)
      RETURNING *`,
      [
        resolvedCustomerId,
        quoteRequestId || null,
        bookingId || null,
        actor.id,
        env.TWILIO_VOICE_CALLER_ID,
        normalizedTo,
        callSid,
        initialStatus,
        durationSeconds || 0,
        outcome || null,
        notes || null,
        Boolean(recordingConsentConfirmed),
        mode === "manual_log" ? new Date() : null,
      ]
    );

    await recordAuditLog({
      adminId: actor.id,
      actorEmail: actor.email,
      action: "telephone_call_logged",
      resourceType: "call_log",
      resourceId: logRes.rows[0].id,
      details: { toNumber: normalizedTo, mode: mode || "browser_sdk", callSid },
      ipAddress: req.ip,
    });

    res.status(201).json({ success: true, call: logRes.rows[0] });
  } catch (err) {
    next(err);
  }
}

export async function updateCallLog(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const id = String(req.params.id);
    const { outcome, notes, status, durationSeconds, quoteRequestId, bookingId } = req.body as {
      outcome?: string;
      notes?: string;
      status?: string;
      durationSeconds?: number;
      quoteRequestId?: string;
      bookingId?: string;
    };

    const updated = await query(
      `UPDATE public.call_logs
       SET outcome = COALESCE($2, outcome),
           notes = COALESCE($3, notes),
           status = COALESCE($4, status),
           duration_seconds = COALESCE($5, duration_seconds),
           quote_request_id = COALESCE($6, quote_request_id),
           booking_id = COALESCE($7, booking_id),
           ended_at = CASE WHEN $4 IN ('completed', 'busy', 'no-answer', 'failed', 'canceled') AND ended_at IS NULL THEN NOW() ELSE ended_at END
       WHERE id = $1
       RETURNING *`,
      [
        id,
        outcome ?? null,
        notes ?? null,
        status ?? null,
        durationSeconds ?? null,
        quoteRequestId ?? null,
        bookingId ?? null,
      ]
    );
    if (!updated.rows[0]) throw new AppError("Call record not found.", 404);

    res.json({ success: true, call: updated.rows[0] });
  } catch (err) {
    next(err);
  }
}

export async function attendConversation(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const id = String(req.params.id);
    const { actionSummary } = (req.body || {}) as { actionSummary?: string };
    const actor = req.admin!;

    const check = await query<{ id: string; reference_code: string | null; subject: string | null }>(
      `SELECT id, reference_code, subject FROM public.conversations WHERE id = $1 AND deleted_at IS NULL`,
      [id]
    );
    if (!check.rows[0]) throw new AppError("Conversation not found.", 404);

    await recordRequestHandler({
      recordType: "conversation",
      recordId: id,
      adminId: actor.id,
      adminName: actor.fullName,
      actionSummary: actionSummary?.trim() || "Attended to customer conversation",
    });

    await recordAuditLog({
      adminId: actor.id,
      actorEmail: actor.email,
      action: "conversation_attended",
      resourceType: "conversation",
      resourceId: id,
      resourceReference: check.rows[0].reference_code || check.rows[0].subject || undefined,
      ipAddress: req.ip,
    });

    res.json({ success: true, message: `Recorded ${actor.fullName} as attending to this conversation.` });
  } catch (err) {
    next(err);
  }
}

export async function deleteConversation(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const id = String(req.params.id);
    const deleted = await softDeleteByType("conversation", id, req);
    res.json({ success: true, message: `Conversation "${deleted.label}" moved to Trash.` });
  } catch (err) {
    next(err);
  }
}
