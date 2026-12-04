import crypto from "crypto";
import { NextFunction, Request, Response } from "express";
import { z } from "zod";
import { query, withTransaction } from "../config/database";
import { AppError } from "../middleware/errorHandler";
import { recordAuditLog } from "../services/auditService";
import { upsertCustomer } from "../services/customerService";
import { sendBookingConfirmationEmail, sendTransactionalEmail } from "../services/emailService";
import { broadcastAdminEvent, createNotification } from "../services/notificationService";
import { recordStatusHistory, updateEntityStatus } from "../services/statusService";
import { getRequestHandlers, recordRequestHandler } from "../services/handlerService";
import { allocateSerialReference } from "../utils/references";
import { softDeleteByType } from "./trashController";

const adminCreateQuoteSchema = z.object({
  fullName: z.string().trim().min(2).max(100),
  email: z.string().trim().email(),
  phone: z.string().trim().min(7).max(25),
  serviceType: z.string().trim().min(1).max(120),
  propertyType: z.string().trim().max(80).optional(),
  postcode: z.string().trim().min(2).max(16),
  preferredDate: z.string().trim().optional(),
  preferredTimeSlot: z.string().trim().optional(),
  frequency: z.string().trim().optional(),
  propertySize: z.string().trim().optional(),
  additionalDetails: z.string().trim().max(2000).optional(),
  quotedAmountGbp: z.coerce.number().nonnegative().optional(),
  initialStatus: z.string().default("pending"),
  notifyCustomer: z.boolean().default(true),
});

export function buildQuoteFilterQuery(queryParams: Record<string, unknown>) {
  const search = typeof queryParams.search === "string" ? queryParams.search.trim() : "";
  const status = typeof queryParams.status === "string" ? queryParams.status.trim() : "";
  const assignedAdminId =
    typeof queryParams.assignedAdminId === "string" ? queryParams.assignedAdminId.trim() : "";
  const from = typeof queryParams.from === "string" ? queryParams.from.trim() : "";
  const to = typeof queryParams.to === "string" ? queryParams.to.trim() : "";
  const sortBy = typeof queryParams.sortBy === "string" ? queryParams.sortBy : "created_at";
  const sortOrder = queryParams.sortOrder === "asc" ? "ASC" : "DESC";

  const conditions: string[] = ["q.deleted_at IS NULL"];
  const params: unknown[] = [];

  if (search) {
    params.push(`%${search}%`);
    conditions.push(
      `(c.full_name ILIKE $${params.length} OR c.email ILIKE $${params.length} OR c.phone ILIKE $${params.length} OR q.reference_code ILIKE $${params.length} OR q.postcode ILIKE $${params.length} OR q.service_type ILIKE $${params.length})`
    );
  }
  if (status) {
    params.push(status.split(",").map((s) => s.trim()).filter(Boolean));
    conditions.push(`q.status = ANY($${params.length}::text[])`);
  }
  if (assignedAdminId) {
    if (assignedAdminId === "unassigned") {
      conditions.push(`q.assigned_admin_id IS NULL`);
    } else {
      params.push(assignedAdminId);
      conditions.push(`q.assigned_admin_id = $${params.length}`);
    }
  }
  if (from) {
    params.push(from);
    conditions.push(`q.created_at >= $${params.length}::date`);
  }
  if (to) {
    params.push(to);
    conditions.push(`q.created_at < ($${params.length}::date + INTERVAL '1 day')`);
  }

  const allowedSortCols: Record<string, string> = {
    created_at: "q.created_at",
    updated_at: "q.updated_at",
    status: "q.status",
    customer_name: "c.full_name",
    preferred_date: "q.preferred_date",
  };
  const orderCol = allowedSortCols[sortBy] || "q.created_at";
  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";

  return { whereClause, params, orderBy: `${orderCol} ${sortOrder}` };
}

export async function listQuotes(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { whereClause, params, orderBy } = buildQuoteFilterQuery(req.query);
    const limit = Math.min(Number(req.query.limit || 100), 500);
    params.push(limit);

    const result = await query(
      `SELECT q.*,
              c.full_name AS customer_name, c.email AS customer_email, c.phone AS customer_phone,
              a.full_name AS assigned_admin_name,
              rs.label AS status_label, rs.color_hex AS status_color, rs.badge_bg AS status_bg, rs.badge_text AS status_text
       FROM public.quote_requests q
       INNER JOIN public.customers c ON c.id = q.customer_id
       LEFT JOIN public.administrators a ON a.id = q.assigned_admin_id
       LEFT JOIN public.request_statuses rs ON rs.record_type = 'quote' AND rs.code = q.status
       ${whereClause}
       ORDER BY ${orderBy}
       LIMIT $${params.length}`,
      params
    );

    res.json({ success: true, quotes: result.rows });
  } catch (err) {
    next(err);
  }
}

export async function getQuoteDetail(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const id = String(req.params.id);
    const quoteRes = await query(
      `SELECT q.*,
              c.full_name AS customer_name, c.email AS customer_email, c.phone AS customer_phone,
              c.whatsapp_number AS customer_whatsapp, c.address_line AS customer_address,
              a.full_name AS assigned_admin_name
       FROM public.quote_requests q
       INNER JOIN public.customers c ON c.id = q.customer_id
       LEFT JOIN public.administrators a ON a.id = q.assigned_admin_id
       WHERE q.id = $1 AND q.deleted_at IS NULL`,
      [id]
    );
    if (quoteRes.rows.length === 0) throw new AppError("Quote request not found.", 404);

    const [history, notes, convs, linkedBookings, handlers] = await Promise.all([
      query(
        `SELECT * FROM public.status_history WHERE record_type = 'quote' AND record_id = $1 ORDER BY created_at DESC`,
        [id]
      ),
      query(
        `SELECT n.*, COALESCE(a.full_name, n.author_name_snapshot) AS author_name FROM public.internal_notes n
         LEFT JOIN public.administrators a ON a.id = n.author_admin_id
         WHERE n.record_type = 'quote' AND n.record_id = $1 ORDER BY n.created_at DESC`,
        [id]
      ),
      query(
        `SELECT conv.*,
                (SELECT json_agg(m ORDER BY m.sent_at ASC) FROM public.messages m WHERE m.conversation_id = conv.id) AS messages
         FROM public.conversations conv
         WHERE conv.quote_request_id = $1 AND conv.deleted_at IS NULL ORDER BY conv.last_message_at DESC`,
        [id]
      ),
      query(
        `SELECT id, reference_code, quote_reference, scheduled_date, start_time, end_time, status, service_job_status, price_gbp
         FROM public.bookings WHERE quote_request_id = $1 AND deleted_at IS NULL ORDER BY created_at DESC`,
        [id]
      ),
      getRequestHandlers("quote", id),
    ]);

    res.json({
      success: true,
      quote: quoteRes.rows[0],
      statusHistory: history.rows,
      internalNotes: notes.rows,
      conversations: convs.rows,
      linkedBookings: linkedBookings.rows,
      handlers,
    });
  } catch (err) {
    next(err);
  }
}

export async function adminCreateQuote(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const parsed = adminCreateQuoteSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ success: false, message: "Invalid quote payload." });
      return;
    }

    const d = parsed.data;
    const actor = req.admin!;

    const created = await withTransaction(async (client) => {
      const refCode = await allocateSerialReference("ECS-REQ", client);
      const rfcId = `<quote-${refCode.toLowerCase()}-${crypto.randomUUID().slice(0, 8)}@exclusivecleaningsolutions.co.uk>`;

      const customer = await upsertCustomer(
        {
          fullName: d.fullName,
          email: d.email,
          phone: d.phone,
          postcode: d.postcode,
          propertyType: d.propertyType || null,
          propertySize: d.propertySize || null,
          source: "admin_created",
          createdByAdminId: actor.id,
        },
        client
      );

      const qRes = await client.query<{ id: string; reference_code: string }>(
        `INSERT INTO public.quote_requests (
          reference_code, customer_id, service_type, property_type, postcode,
          preferred_date, preferred_time_slot, frequency, property_size, additional_details,
          quoted_amount_gbp, status, assigned_admin_id, assigned_at, assigned_by, created_by_admin_id
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, NOW(), $13, $13)
        RETURNING id, reference_code`,
        [
          refCode,
          customer.id,
          d.serviceType,
          d.propertyType || null,
          d.postcode.toUpperCase(),
          d.preferredDate || null,
          d.preferredTimeSlot || null,
          d.frequency || null,
          d.propertySize || null,
          d.additionalDetails || null,
          d.quotedAmountGbp ?? null,
          d.initialStatus,
          actor.id,
        ]
      );
      const quote = qRes.rows[0];

      await recordStatusHistory(
        {
          recordType: "quote",
          recordId: quote.id,
          customerId: customer.id,
          previousStatus: null,
          newStatus: d.initialStatus,
          changedByAdminId: actor.id,
          changedByLabel: actor.fullName,
          reasonNote: "Quote request created by administrator",
        },
        client
      );

      const convRes = await client.query<{ id: string }>(
        `INSERT INTO public.conversations (
          customer_id, channel, subject, status, quote_request_id, reference_code, assigned_admin_id, email_thread_id, last_message_preview
        ) VALUES ($1, 'quote_thread', $2, 'replied', $3, $4, $5, $6, $7)
        RETURNING id`,
        [
          customer.id,
          `[${quote.reference_code}] ${d.serviceType} Quote`,
          quote.id,
          quote.reference_code,
          actor.id,
          rfcId,
          `Quote created for ${d.serviceType} (${d.postcode.toUpperCase()})`,
        ]
      );

      return { customer, quote, convId: convRes.rows[0].id, rfcId };
    });

    if (d.notifyCustomer) {
      const priceText = d.quotedAmountGbp ? `\nQuoted Amount: £${d.quotedAmountGbp.toFixed(2)}` : "";
      const bodyText = `Hello ${d.fullName},\n\nThank you for contacting Exclusive Cleaning Solutions. We have created a quote enquiry [${created.quote.reference_code}] for ${d.serviceType} at ${d.postcode.toUpperCase()}.${priceText}\n\n${d.additionalDetails ? `Notes: ${d.additionalDetails}\n\n` : ""}Simply reply to this email if you would like to proceed or have any questions.`;
      const emailRes = await sendTransactionalEmail({
        to: d.email,
        subject: `[${created.quote.reference_code}] Your Cleaning Quote — Exclusive Cleaning Solutions`,
        text: bodyText,
        customMessageId: created.rfcId,
      });

      await query(
        `INSERT INTO public.messages (
          conversation_id, customer_id, channel, direction, sender_type, sender_admin_id,
          source_system, from_address, to_address, subject, body_text, external_message_id, delivery_status
        ) VALUES ($1, $2, 'email', 'outbound', 'admin', $3, 'admin_dashboard', 'contactus@exclusivecleaningsolutions.co.uk', $4, $5, $6, $7, $8)`,
        [
          created.convId,
          created.customer.id,
          actor.id,
          d.email,
          `[${created.quote.reference_code}] Your Cleaning Quote — Exclusive Cleaning Solutions`,
          bodyText,
          emailRes.rfcMessageId,
          emailRes.sent ? "sent" : "failed",
        ]
      );
    }

    await recordAuditLog({
      adminId: actor.id,
      actorEmail: actor.email,
      action: "quote_created_by_admin",
      resourceType: "quote_request",
      resourceId: created.quote.id,
      resourceReference: created.quote.reference_code,
      details: { referenceCode: created.quote.reference_code, customerEmail: d.email },
      ipAddress: req.ip,
    });

    res.status(201).json({ success: true, quote: created.quote, conversationId: created.convId });
  } catch (err) {
    next(err);
  }
}

export async function updateQuote(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const id = String(req.params.id);
    const schema = z.object({
      serviceType: z.string().trim().min(1).max(120).optional(),
      propertyType: z.string().trim().max(80).nullable().optional(),
      postcode: z.string().trim().min(2).max(16).optional(),
      quotedAmountGbp: z.coerce.number().nonnegative().nullable().optional(),
      preferredDate: z.string().nullable().optional(),
      preferredTimeSlot: z.string().nullable().optional(),
      frequency: z.string().nullable().optional(),
      propertySize: z.string().nullable().optional(),
      additionalDetails: z.string().nullable().optional(),
      followUpAt: z.string().nullable().optional(),
      followUpNote: z.string().nullable().optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ success: false, message: "Invalid quote update payload." });
      return;
    }

    const d = parsed.data;
    const actor = req.admin!;
    const updated = await query(
      `UPDATE public.quote_requests
       SET service_type = COALESCE($2, service_type),
           property_type = CASE WHEN $3::text IS NOT NULL THEN NULLIF($3, '') ELSE property_type END,
           postcode = COALESCE(UPPER($4), postcode),
           quoted_amount_gbp = CASE WHEN $5::numeric IS NOT NULL THEN $5 ELSE quoted_amount_gbp END,
           preferred_date = CASE WHEN $6::text IS NOT NULL THEN NULLIF($6, '')::date ELSE preferred_date END,
           preferred_time_slot = CASE WHEN $7::text IS NOT NULL THEN NULLIF($7, '') ELSE preferred_time_slot END,
           frequency = CASE WHEN $8::text IS NOT NULL THEN NULLIF($8, '') ELSE frequency END,
           property_size = CASE WHEN $9::text IS NOT NULL THEN NULLIF($9, '') ELSE property_size END,
           additional_details = CASE WHEN $10::text IS NOT NULL THEN $10 ELSE additional_details END,
           follow_up_at = CASE WHEN $11::text IS NOT NULL THEN NULLIF($11, '')::timestamptz ELSE follow_up_at END,
           follow_up_note = CASE WHEN $12::text IS NOT NULL THEN $12 ELSE follow_up_note END
       WHERE id = $1 AND deleted_at IS NULL
       RETURNING *`,
      [
        id,
        d.serviceType ?? null,
        d.propertyType === undefined ? null : (d.propertyType ?? ""),
        d.postcode ?? null,
        d.quotedAmountGbp ?? null,
        d.preferredDate === undefined ? null : (d.preferredDate ?? ""),
        d.preferredTimeSlot === undefined ? null : (d.preferredTimeSlot ?? ""),
        d.frequency === undefined ? null : (d.frequency ?? ""),
        d.propertySize === undefined ? null : (d.propertySize ?? ""),
        d.additionalDetails ?? null,
        d.followUpAt === undefined ? null : (d.followUpAt ?? ""),
        d.followUpNote ?? null,
      ]
    );
    if (updated.rows.length === 0) throw new AppError("Quote request not found.", 404);

    await recordRequestHandler({
      recordType: "quote",
      recordId: id,
      adminId: actor.id,
      adminName: actor.fullName,
      actionSummary: "Edited request details",
    });

    await recordAuditLog({
      adminId: actor.id,
      actorEmail: actor.email,
      action: "quote_updated",
      resourceType: "quote_request",
      resourceId: id,
      resourceReference: updated.rows[0].reference_code,
      details: { referenceCode: updated.rows[0].reference_code, ...d },
      ipAddress: req.ip,
    });

    res.json({ success: true, quote: updated.rows[0] });
  } catch (err) {
    next(err);
  }
}

export async function updateQuoteStatus(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const id = String(req.params.id);
    const { status, reasonNote, notifyCustomer } = req.body as {
      status: string;
      reasonNote?: string;
      notifyCustomer?: boolean;
    };

    const actor = req.admin!;
    const result = await updateEntityStatus({
      recordType: "quote",
      recordId: id,
      newStatus: status,
      changedByAdminId: actor.id,
      changedByLabel: actor.fullName,
      reasonNote,
    });

    const quoteMeta = await query<{ reference_code: string }>(
      `SELECT reference_code FROM public.quote_requests WHERE id = $1`,
      [id]
    );
    const quoteRef = quoteMeta.rows[0]?.reference_code || null;

    await recordRequestHandler({
      recordType: "quote",
      recordId: id,
      adminId: actor.id,
      adminName: actor.fullName,
      actionSummary: `Updated status to ${result.label}`,
    });

    // Keep linked quote_thread conversations synchronized so attending to a quote resolves/updates unresolved messages
    const resolvedStatuses = new Set(["completed", "approved", "rejected", "cancelled"]);
    const attendedStatuses = new Set(["reviewed", "in_progress", "quoted", "awaiting_customer", "on_hold"]);
    if (resolvedStatuses.has(result.newStatus)) {
      await query(
        `UPDATE public.conversations
         SET status = 'resolved', unread_count = 0, last_handled_by_admin_id = $2, last_handled_by_name = $3, last_handled_at = NOW()
         WHERE quote_request_id = $1 AND deleted_at IS NULL AND status IN ('unread', 'read', 'pending_response', 'replied', 'awaiting_customer')`,
        [id, actor.id, actor.fullName]
      );
    } else if (attendedStatuses.has(result.newStatus)) {
      const targetConvStatus = result.newStatus === "awaiting_customer" ? "awaiting_customer" : "replied";
      await query(
        `UPDATE public.conversations
         SET status = $2, unread_count = 0, last_handled_by_admin_id = $3, last_handled_by_name = $4, last_handled_at = NOW()
         WHERE quote_request_id = $1 AND deleted_at IS NULL AND status IN ('unread', 'read', 'pending_response')`,
        [id, targetConvStatus, actor.id, actor.fullName]
      );
    }

    await recordAuditLog({
      adminId: actor.id,
      actorEmail: actor.email,
      action: "quote_status_changed",
      resourceType: "quote_request",
      resourceId: id,
      resourceReference: quoteRef,
      details: { referenceCode: quoteRef, previousStatus: result.previousStatus, newStatus: result.newStatus, reasonNote },
      ipAddress: req.ip,
    });

    if (notifyCustomer && result.customerId) {
      const qRes = await query<{
        reference_code: string;
        service_type: string;
        full_name: string;
        email: string | null;
      }>(
        `SELECT q.reference_code, q.service_type, c.full_name, c.email
         FROM public.quote_requests q INNER JOIN public.customers c ON c.id = q.customer_id
         WHERE q.id = $1`,
        [id]
      );
      const info = qRes.rows[0];
      if (info?.email) {
        await sendTransactionalEmail({
          to: info.email,
          subject: `[${info.reference_code}] Quote Status Update: ${result.label}`,
          text: `Hello ${info.full_name},\n\nThe status of your cleaning quote [${info.reference_code}] (${info.service_type}) has been updated to: ${result.label}.\n\nIf you have any questions, reply to this email or call +44 7848 116898.`,
        });
      }
    }

    // Sync linked bookings' job status when quote status becomes completed, cancelled, or in_progress
    if (result.newStatus === "completed" || result.newStatus === "cancelled" || result.newStatus === "in_progress") {
      const linkedBks = await query<{ id: string; status: string; service_job_status: string }>(
        `SELECT id, status, service_job_status FROM public.bookings
         WHERE quote_request_id = $1 AND deleted_at IS NULL`,
        [id]
      );
      for (const bk of linkedBks.rows) {
        if (result.newStatus === "completed" && (bk.status !== "completed" || bk.service_job_status !== "completed")) {
          if (bk.status !== "completed" && bk.status !== "cancelled") {
            await updateEntityStatus({
              recordType: "booking",
              recordId: bk.id,
              newStatus: "completed",
              changedByAdminId: actor.id,
              changedByLabel: actor.fullName,
              reasonNote: `Synced automatically when quote ${quoteRef || id} was marked completed`,
            });
          }
          if (bk.service_job_status !== "completed" && bk.service_job_status !== "cancelled") {
            await updateEntityStatus({
              recordType: "service",
              recordId: bk.id,
              newStatus: "completed",
              changedByAdminId: actor.id,
              changedByLabel: actor.fullName,
              reasonNote: `Synced automatically when quote ${quoteRef || id} was marked completed`,
            });
          }
          broadcastAdminEvent("booking_updated", { id: bk.id, status: "completed" });
        } else if (result.newStatus === "cancelled" && bk.status !== "cancelled" && bk.status !== "completed") {
          await updateEntityStatus({
            recordType: "booking",
            recordId: bk.id,
            newStatus: "cancelled",
            changedByAdminId: actor.id,
            changedByLabel: actor.fullName,
            reasonNote: `Synced automatically when quote ${quoteRef || id} was cancelled`,
          });
          if (bk.service_job_status !== "cancelled") {
            await updateEntityStatus({
              recordType: "service",
              recordId: bk.id,
              newStatus: "cancelled",
              changedByAdminId: actor.id,
              changedByLabel: actor.fullName,
              reasonNote: `Synced automatically when quote ${quoteRef || id} was cancelled`,
            });
          }
          broadcastAdminEvent("booking_updated", { id: bk.id, status: "cancelled" });
        } else if (
          result.newStatus === "in_progress" &&
          (bk.service_job_status === "new" || bk.service_job_status === "pending" || bk.service_job_status === "assigned")
        ) {
          await updateEntityStatus({
            recordType: "service",
            recordId: bk.id,
            newStatus: "in_progress",
            changedByAdminId: actor.id,
            changedByLabel: actor.fullName,
            reasonNote: `Synced automatically when quote ${quoteRef || id} moved to In Progress`,
          });
          broadcastAdminEvent("booking_updated", { id: bk.id, status: bk.status });
        }
      }
    }

    broadcastAdminEvent("quote_updated", { id, status: result.newStatus });
    res.json({ success: true, ...result });
  } catch (err) {
    next(err);
  }
}

export async function attendQuote(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const id = String(req.params.id);
    const { actionSummary } = (req.body || {}) as { actionSummary?: string };
    const actor = req.admin!;

    const check = await query<{ id: string; reference_code: string }>(
      `SELECT id, reference_code FROM public.quote_requests WHERE id = $1 AND deleted_at IS NULL`,
      [id]
    );
    if (!check.rows[0]) throw new AppError("Quote request not found.", 404);

    await recordRequestHandler({
      recordType: "quote",
      recordId: id,
      adminId: actor.id,
      adminName: actor.fullName,
      actionSummary: actionSummary?.trim() || "Attended to customer request",
    });

    await recordAuditLog({
      adminId: actor.id,
      actorEmail: actor.email,
      action: "quote_attended",
      resourceType: "quote_request",
      resourceId: id,
      resourceReference: check.rows[0].reference_code,
      details: { referenceCode: check.rows[0].reference_code, actionSummary: actionSummary || "Attended to customer request" },
      ipAddress: req.ip,
    });

    res.json({ success: true, message: `Recorded ${actor.fullName} as attending to ${check.rows[0].reference_code}.` });
  } catch (err) {
    next(err);
  }
}

export async function deleteQuote(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const id = String(req.params.id);
    const deleted = await softDeleteByType("quote", id, req);
    res.json({ success: true, message: `Quote request ${deleted.referenceCode} moved to Trash.` });
  } catch (err) {
    next(err);
  }
}

export async function respondToQuote(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const id = String(req.params.id);
    const { subject, bodyText, quotedAmountGbp, updateStatusTo } = req.body as {
      subject?: string;
      bodyText: string;
      quotedAmountGbp?: number;
      updateStatusTo?: string;
    };
    if (!bodyText || !bodyText.trim()) {
      throw new AppError("Response message body is required.", 400);
    }

    const actor = req.admin!;
    const qRes = await query<{
      id: string;
      reference_code: string;
      customer_id: string;
      service_type: string;
      status: string;
      customer_name: string;
      customer_email: string | null;
    }>(
      `SELECT q.id, q.reference_code, q.customer_id, q.service_type, q.status,
              c.full_name AS customer_name, c.email AS customer_email
       FROM public.quote_requests q
       INNER JOIN public.customers c ON c.id = q.customer_id
       WHERE q.id = $1`,
      [id]
    );
    const quote = qRes.rows[0];
    if (!quote) throw new AppError("Quote request not found.", 404);
    if (!quote.customer_email) throw new AppError("Customer has no email address on file.", 400);

    // Find or create linked conversation
    let convRes = await query<{ id: string; email_thread_id: string | null }>(
      `SELECT id, email_thread_id FROM public.conversations WHERE quote_request_id = $1 ORDER BY last_message_at DESC LIMIT 1`,
      [id]
    );
    let convId = convRes.rows[0]?.id;
    let threadId = convRes.rows[0]?.email_thread_id;

    if (!convId) {
      const createdConv = await query<{ id: string }>(
        `INSERT INTO public.conversations (customer_id, channel, subject, status, quote_request_id, assigned_admin_id)
         VALUES ($1, 'quote_thread', $2, 'replied', $3, $4)
         RETURNING id`,
        [quote.customer_id, `[${quote.reference_code}] ${quote.service_type}`, id, actor.id]
      );
      convId = createdConv.rows[0].id;
    }

    const emailSubject = subject?.trim() || `Re: [${quote.reference_code}] ${quote.service_type} Quote — Exclusive Cleaning Solutions`;
    const emailRes = await sendTransactionalEmail({
      to: quote.customer_email,
      subject: emailSubject,
      text: bodyText,
      inReplyTo: threadId,
      references: threadId ? [threadId] : undefined,
    });

    await query(
      `INSERT INTO public.messages (
        conversation_id, customer_id, channel, direction, sender_type, sender_admin_id,
        source_system, from_address, to_address, subject, body_text,
        external_message_id, in_reply_to_id, delivery_status, error_message
      ) VALUES ($1, $2, 'email', 'outbound', 'admin', $3, 'admin_dashboard', 'contactus@exclusivecleaningsolutions.co.uk', $4, $5, $6, $7, $8, $9, $10)`,
      [
        convId,
        quote.customer_id,
        actor.id,
        quote.customer_email,
        emailSubject,
        bodyText,
        emailRes.rfcMessageId,
        threadId || null,
        emailRes.sent ? (emailRes.deliveryMode === "local" ? "sent_local" : "sent") : "failed",
        emailRes.error || null,
      ]
    );

    await query(
      `UPDATE public.conversations
       SET status = 'replied', unread_count = 0, last_admin_reply_at = NOW(), last_message_at = NOW(),
           last_message_preview = $2, email_thread_id = COALESCE(email_thread_id, $3),
           last_handled_by_admin_id = $4, last_handled_by_name = $5, last_handled_at = NOW()
       WHERE id = $1`,
      [convId, bodyText.slice(0, 180), emailRes.rfcMessageId, actor.id, actor.fullName]
    );

    await recordRequestHandler({
      recordType: "quote",
      recordId: id,
      adminId: actor.id,
      adminName: actor.fullName,
      actionSummary: "Sent email reply to customer",
    });

    if (quotedAmountGbp !== undefined) {
      await query(`UPDATE public.quote_requests SET quoted_amount_gbp = $2, last_responded_at = NOW() WHERE id = $1`, [
        id,
        quotedAmountGbp,
      ]);
    } else {
      await query(`UPDATE public.quote_requests SET last_responded_at = NOW() WHERE id = $1`, [id]);
    }

    const nextStatus = updateStatusTo || (quotedAmountGbp !== undefined ? "quoted" : "awaiting_customer");
    if (nextStatus !== quote.status) {
      await updateEntityStatus({
        recordType: "quote",
        recordId: id,
        newStatus: nextStatus,
        changedByAdminId: actor.id,
        changedByLabel: actor.fullName,
        reasonNote: "Updated when sending response to customer",
      });
    }

    await recordAuditLog({
      adminId: actor.id,
      actorEmail: actor.email,
      action: "quote_responded",
      resourceType: "quote_request",
      resourceId: id,
      resourceReference: quote.reference_code,
      details: { referenceCode: quote.reference_code, emailSent: emailRes.sent, deliveryMode: emailRes.deliveryMode, quotedAmountGbp, nextStatus },
      ipAddress: req.ip,
    });

    res.json({
      success: true,
      emailSent: emailRes.sent,
      deliveryMode: emailRes.deliveryMode,
      emailError: emailRes.error,
      conversationId: convId,
    });
  } catch (err) {
    next(err);
  }
}

export async function convertQuoteToBooking(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const id = String(req.params.id);
    const schema = z.object({
      scheduledDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      startTime: z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/),
      endTime: z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/),
      propertyAddress: z.string().max(250).optional(),
      priceGbp: z.coerce.number().nonnegative().optional(),
      initialStatus: z.enum(["pending_confirmation", "new_booking", "scheduled"]).default("pending_confirmation"),
      bypassAvailability: z.boolean().default(false),
      notifyCustomer: z.boolean().default(true),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ success: false, message: "Invalid booking conversion details." });
      return;
    }

    const d = parsed.data;
    const actor = req.admin!;

    const result = await withTransaction(async (client) => {
      const qRes = await client.query<{
        id: string;
        reference_code: string;
        customer_id: string;
        service_id: string | null;
        service_type: string;
        property_type: string | null;
        postcode: string;
        frequency: string | null;
        quoted_amount_gbp: number | null;
        status: string;
        customer_name: string;
        customer_email: string | null;
      }>(
        `SELECT q.*, c.full_name AS customer_name, c.email AS customer_email
         FROM public.quote_requests q INNER JOIN public.customers c ON c.id = q.customer_id
         WHERE q.id = $1 FOR UPDATE`,
        [id]
      );
      const quote = qRes.rows[0];
      if (!quote) throw new AppError("Quote request not found.", 404);

      const bkRef = await allocateSerialReference("ECS-BK", client);
      const bkRes = await client.query(
        `SELECT * FROM public.create_booking_atomic(
          $1, $2, $3, $4, $5, $6, $7, $8, $9::date, $10::time, $11::time, $12, $13, $14, $15, $16, $17
        )`,
        [
          bkRef,
          quote.customer_id,
          quote.id,
          quote.service_id,
          quote.service_type,
          quote.property_type,
          d.propertyAddress || null,
          quote.postcode,
          d.scheduledDate,
          d.startTime,
          d.endTime,
          quote.frequency || "One-Time Cleaning",
          d.priceGbp ?? quote.quoted_amount_gbp ?? null,
          d.initialStatus,
          `Converted from quote ${quote.reference_code}`,
          actor.id,
          d.bypassAvailability,
        ]
      );
      const booking = bkRes.rows[0];
      await client.query(`UPDATE public.bookings SET quote_reference = $2 WHERE id = $1`, [
        booking.id,
        quote.reference_code,
      ]);

      await recordStatusHistory(
        {
          recordType: "booking",
          recordId: booking.id,
          customerId: quote.customer_id,
          previousStatus: null,
          newStatus: d.initialStatus,
          changedByAdminId: actor.id,
          changedByLabel: actor.fullName,
          reasonNote: `Scheduled from quote request ${quote.reference_code} (awaiting customer confirmation)`,
        },
        client
      );

      if (quote.status !== "approved" && quote.status !== "completed") {
        await client.query(`UPDATE public.quote_requests SET status = 'approved' WHERE id = $1`, [quote.id]);
        await recordStatusHistory(
          {
            recordType: "quote",
            recordId: quote.id,
            customerId: quote.customer_id,
            previousStatus: quote.status,
            newStatus: "approved",
            changedByAdminId: actor.id,
            changedByLabel: actor.fullName,
            reasonNote: `Approved and converted to booking ${booking.reference_code}`,
          },
          client
        );
      }

      return { quote, booking };
    });

    if (d.notifyCustomer && result.quote.customer_email) {
      await sendBookingConfirmationEmail({
        toCustomerEmail: result.quote.customer_email,
        customerName: result.quote.customer_name,
        referenceCode: `${result.booking.reference_code} (Quote: ${result.quote.reference_code})`,
        serviceType: result.quote.service_type,
        scheduledDate: d.scheduledDate,
        startTime: d.startTime,
        endTime: d.endTime,
        postcode: result.quote.postcode,
        statusLabel: d.initialStatus.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()),
      });
    }

    await recordAuditLog({
      adminId: actor.id,
      actorEmail: actor.email,
      action: "quote_converted_to_booking",
      resourceType: "booking",
      resourceId: result.booking.id,
      resourceReference: result.booking.reference_code,
      details: {
        quoteReference: result.quote.reference_code,
        bookingReference: result.booking.reference_code,
      },
      ipAddress: req.ip,
    });

    res.status(201).json({
      success: true,
      booking: { ...result.booking, quote_reference: result.quote.reference_code },
    });
  } catch (err) {
    next(err);
  }
}
