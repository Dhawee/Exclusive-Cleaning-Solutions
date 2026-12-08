import crypto from "crypto";
import { NextFunction, Request, Response } from "express";
import twilio from "twilio";
import { env } from "../config/env";
import { query, withTransaction } from "../config/database";
import {
  buildOutboundVoiceTwiml,
  handleInboundVoiceCall,
  updateCallRecordingFromWebhook,
  updateCallStatusFromWebhook,
} from "../services/twilioVoiceService";
import {
  processIncomingWhatsAppMessage,
  updateWhatsAppDeliveryStatus,
  verifyMetaSignature,
} from "../services/whatsappService";
import { broadcastAdminEvent } from "../services/notificationService";
import { IngestEmailTxResult, ingestSynchronizedEmailInTx } from "../services/zohoSyncService";
import { normalizeEmail } from "../utils/references";

export function validateTwilioSignature(req: Request): boolean {
  if (!env.TWILIO_VALIDATE_WEBHOOKS) return true;
  if (!env.TWILIO_AUTH_TOKEN) return false;
  const sig = req.header("x-twilio-signature");
  if (!sig) return false;
  const url = `${env.PUBLIC_BACKEND_URL.replace(/\/+$/, "")}${req.originalUrl}`;
  return twilio.validateRequest(env.TWILIO_AUTH_TOKEN, sig, url, req.body || {});
}

// 1. Meta WhatsApp Webhook Verification (GET)
export function verifyMetaWhatsAppWebhook(req: Request, res: Response): void {
  const mode = req.query["hub.mode"];
  const token = req.query["hub.verify_token"];
  const challenge = req.query["hub.challenge"];

  if (mode === "subscribe" && token && token === env.META_WHATSAPP_VERIFY_TOKEN) {
    res.status(200).send(challenge);
    return;
  }
  res.status(403).send("Verification failed");
}

// 2. Meta WhatsApp Webhook Events (POST)
export async function handleMetaWhatsAppWebhook(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const rawBody = (req as Request & { rawBody?: Buffer }).rawBody;
    if (rawBody && !verifyMetaSignature(rawBody, req.header("x-hub-signature-256"))) {
      res.status(401).json({ success: false, message: "Invalid webhook signature." });
      return;
    }

    const body = req.body as {
      entry?: Array<{
        changes?: Array<{
          value?: {
            contacts?: Array<{ wa_id?: string; profile?: { name?: string } }>;
            messages?: Array<{
              id: string;
              from: string;
              timestamp?: string;
              type?: string;
              text?: { body?: string };
              button?: { text?: string };
            }>;
            statuses?: Array<{
              id: string;
              status: string;
              errors?: Array<{ message?: string }>;
            }>;
          };
        }>;
      }>;
    };

    for (const entry of body.entry || []) {
      for (const change of entry.changes || []) {
        const val = change.value;
        if (!val) continue;

        for (const msg of val.messages || []) {
          const contact = val.contacts?.find((c) => c.wa_id === msg.from);
          const textBody = msg.text?.body || msg.button?.text || `[${msg.type || "media"} message]`;
          await processIncomingWhatsAppMessage({
            fromPhone: msg.from.startsWith("+") ? msg.from : `+${msg.from}`,
            profileName: contact?.profile?.name || msg.from,
            bodyText: textBody,
            externalMessageId: msg.id,
            timestamp: msg.timestamp ? new Date(Number(msg.timestamp) * 1000) : new Date(),
            rawPayload: msg,
          });
        }

        for (const st of val.statuses || []) {
          await updateWhatsAppDeliveryStatus(st.id, st.status, st.errors?.[0]?.message);
        }
      }
    }

    res.status(200).json({ received: true });
  } catch (err) {
    next(err);
  }
}

// 3. Twilio WhatsApp Webhook (POST)
export async function handleTwilioWhatsAppWebhook(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    if (!validateTwilioSignature(req)) {
      res.status(403).send("Invalid Twilio signature");
      return;
    }

    const { From, ProfileName, Body, MessageSid, MessageStatus } = req.body as Record<string, string>;
    if (MessageSid && MessageStatus) {
      await updateWhatsAppDeliveryStatus(MessageSid, MessageStatus);
    } else if (From && Body && MessageSid) {
      await processIncomingWhatsAppMessage({
        fromPhone: From,
        profileName: ProfileName || From,
        bodyText: Body,
        externalMessageId: MessageSid,
        rawPayload: req.body,
      });
    }

    res.status(200).type("text/xml").send("<Response></Response>");
  } catch (err) {
    next(err);
  }
}

// 4. Twilio Voice TwiML (Outbound & Inbound)
export async function handleTwilioVoiceTwiml(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    if (!validateTwilioSignature(req)) {
      res.status(403).send("Invalid Twilio signature");
      return;
    }

    const toParam = (req.body?.To || req.query?.to) as string | undefined;
    const fromParam = (req.body?.From || "") as string;
    const callSid = req.body?.CallSid as string | undefined;

    // Outbound from browser Twilio Client starts with "client:"
    if (fromParam.startsWith("client:") || (req.query?.to && toParam)) {
      const xml = buildOutboundVoiceTwiml({ toNumber: toParam });
      res.status(200).type("text/xml").send(xml);
      return;
    }

    // Otherwise treat as inbound PSTN call to business Twilio number
    if (callSid && fromParam) {
      const xml = await handleInboundVoiceCall({
        callSid,
        fromNumber: fromParam,
        toNumber: toParam || env.TWILIO_VOICE_CALLER_ID,
      });
      res.status(200).type("text/xml").send(xml);
      return;
    }

    res.status(200).type("text/xml").send("<Response><Say>Thank you for calling Exclusive Cleaning Solutions.</Say></Response>");
  } catch (err) {
    next(err);
  }
}

// 5. Twilio Voice Call Status Callback
export async function handleTwilioVoiceStatus(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    if (!validateTwilioSignature(req)) {
      res.status(403).send("Invalid Twilio signature");
      return;
    }

    const { CallSid, CallStatus, CallDuration, From, To } = req.body as Record<string, string>;
    if (CallSid && CallStatus) {
      await updateCallStatusFromWebhook({
        callSid: CallSid,
        callStatus: CallStatus,
        callDuration: CallDuration,
        fromNumber: From,
        toNumber: To,
      });
    }

    res.status(200).json({ received: true });
  } catch (err) {
    next(err);
  }
}

// 6. Twilio Voice Recording Callback
export async function handleTwilioVoiceRecording(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    if (!validateTwilioSignature(req)) {
      res.status(403).send("Invalid Twilio signature");
      return;
    }

    const { CallSid, RecordingSid, RecordingUrl } = req.body as Record<string, string>;
    if (CallSid && RecordingSid && RecordingUrl) {
      await updateCallRecordingFromWebhook({
        callSid: CallSid,
        recordingSid: RecordingSid,
        recordingUrl: RecordingUrl,
      });
    }

    res.status(200).json({ received: true });
  } catch (err) {
    next(err);
  }
}

const SVIX_TOLERANCE_SECONDS = 300; // 5-minute replay tolerance

function verifySvixSignature(
  secret: string,
  svixId: string,
  svixTs: string,
  rawBody: Buffer,
  svixSigHeader: string
): boolean {
  const secretBytes = Buffer.from(secret.replace(/^whsec_/, ""), "base64");
  const signedContent = `${svixId}.${svixTs}.${rawBody.toString("utf8")}`;
  const expectedBuf = crypto.createHmac("sha256", secretBytes).update(signedContent).digest();

  for (const part of svixSigHeader.split(" ")) {
    const [version, sigB64] = part.split(",", 2);
    if (version !== "v1" || !sigB64) continue;
    const actualBuf = Buffer.from(sigB64, "base64");
    if (actualBuf.length === expectedBuf.length && crypto.timingSafeEqual(actualBuf, expectedBuf)) {
      return true;
    }
  }
  return false;
}

// 7. Resend Email Delivery & Inbound Webhooks
export async function handleResendWebhook(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const rawBody = (req as Request & { rawBody?: Buffer }).rawBody;
    if (env.NODE_ENV === "production" && !env.RESEND_WEBHOOK_SECRET) {
      res.status(503).json({ success: false, message: "Resend webhook secret is not configured." });
      return;
    }

    const svixSig = req.header("svix-signature");
    const svixId = req.header("svix-id");
    const svixTs = req.header("svix-timestamp");

    if (env.RESEND_WEBHOOK_SECRET) {
      if (!svixSig || !svixId || !svixTs || !rawBody) {
        res.status(401).json({ success: false, message: "Missing webhook signature headers." });
        return;
      }

      const tsNum = Number(svixTs);
      const nowSec = Math.floor(Date.now() / 1000);
      if (!Number.isInteger(tsNum) || Math.abs(nowSec - tsNum) > SVIX_TOLERANCE_SECONDS) {
        res.status(401).json({ success: false, message: "Stale or invalid Resend webhook timestamp." });
        return;
      }

      if (!verifySvixSignature(env.RESEND_WEBHOOK_SECRET, svixId, svixTs, rawBody, svixSig)) {
        res.status(401).json({ success: false, message: "Invalid Resend webhook signature." });
        return;
      }
    }

    const event = req.body as {
      type?: string;
      created_at?: string;
      data?: {
        email_id?: string;
        from?: string;
        to?: string[];
        subject?: string;
        text?: string;
        html?: string;
        reason?: string;
        bounce?: { type?: string; subType?: string };
        headers?: Record<string, string>;
      };
    };

    const messageId = event.data?.headers?.["message-id"] || null;
    const providerEmailId = event.data?.email_id || null;
    const eventTimestamp =
      svixTs && Number.isInteger(Number(svixTs)) ? new Date(Number(svixTs) * 1000) : new Date();
    const sanitizedMetadata = {
      eventCreatedAt: event.created_at || null,
      bounceType: event.data?.bounce?.type || null,
      bounceSubType: event.data?.bounce?.subType || null,
      reason: event.data?.reason || null,
    };

    let fetchedInbound: {
      emailText: string;
      emailHtml: string | null;
      emailHeaders: Record<string, string>;
    } | null = null;

    if (event.type === "email.received" && event.data) {
      let emailText = event.data.text || "";
      let emailHtml = event.data.html || null;
      let emailHeaders = event.data.headers || {};

      if (!emailText && !emailHtml && event.data.email_id && env.RESEND_API_KEY) {
        try {
          const rResp = await fetch(
            `https://api.resend.com/emails/receiving/${encodeURIComponent(event.data.email_id)}`,
            { headers: { Authorization: `Bearer ${env.RESEND_API_KEY}` } }
          );
          if (rResp.ok) {
            const fullEmail = (await rResp.json()) as {
              text?: string;
              html?: string;
              headers?: Record<string, string>;
            };
            emailText = fullEmail.text || "";
            emailHtml = fullEmail.html || null;
            emailHeaders = { ...emailHeaders, ...(fullEmail.headers || {}) };
          }
        } catch (fetchErr) {
          console.warn("[ResendWebhook] Failed to fetch received email content:", fetchErr);
        }
      }

      fetchedInbound = { emailText, emailHtml, emailHeaders };
    }

    const outcome = await withTransaction(async (client) => {
      if (svixId) {
        await client.query(`SELECT pg_advisory_xact_lock(hashtext($1))`, [svixId]);
        const already = await client.query<{ svix_id: string }>(
          `SELECT svix_id FROM public.resend_webhook_events WHERE svix_id = $1 LIMIT 1`,
          [svixId]
        );
        if (already.rows.length > 0) {
          return { duplicate: true, ingestResult: null as IngestEmailTxResult | null };
        }
      }

      let ingestResult: IngestEmailTxResult | null = null;

      if (event.type === "email.sent") {
        if (providerEmailId || messageId) {
          await client.query(
            `UPDATE public.email_outbox
             SET delivery_status = 'accepted',
                 updated_at = NOW()
             WHERE (($1::text IS NOT NULL AND provider_message_id = $1)
                 OR ($2::text IS NOT NULL AND rfc_message_id = $2))
               AND delivery_status = 'pending'`,
            [providerEmailId, messageId]
          );
        }
      } else if (event.type === "email.delivery_delayed") {
        if (messageId) {
          await client.query(
            `UPDATE public.messages
             SET delivery_status = 'delivery_delayed', error_message = $2
             WHERE external_message_id = $1
               AND delivery_status IN ('sent', 'pending', 'accepted')`,
            [messageId, event.type]
          );
        }
        if (providerEmailId || messageId) {
          await client.query(
            `UPDATE public.email_outbox
             SET delivery_status = 'delivery_delayed',
                 last_error = $3,
                 updated_at = NOW()
             WHERE (($1::text IS NOT NULL AND provider_message_id = $1)
                 OR ($2::text IS NOT NULL AND rfc_message_id = $2))
               AND delivery_status IN ('pending', 'accepted')`,
            [providerEmailId, messageId, event.type]
          );
        }
      } else if (event.type === "email.delivered") {
        if (messageId) {
          await client.query(
            `UPDATE public.messages
             SET delivery_status = 'delivered'
             WHERE external_message_id = $1
               AND delivery_status IN ('sent', 'pending', 'accepted', 'delivery_delayed')`,
            [messageId]
          );
        }
        if (providerEmailId || messageId) {
          await client.query(
            `UPDATE public.email_outbox
             SET delivery_status = 'delivered',
                 delivered_at = COALESCE(delivered_at, NOW()),
                 updated_at = NOW()
             WHERE (($1::text IS NOT NULL AND provider_message_id = $1)
                 OR ($2::text IS NOT NULL AND rfc_message_id = $2))
               AND delivery_status IN ('pending', 'accepted', 'delivery_delayed')`,
            [providerEmailId, messageId]
          );
        }
      } else if (event.type === "email.bounced") {
        if (messageId) {
          await client.query(
            `UPDATE public.messages
             SET delivery_status = 'bounced', error_message = $2
             WHERE external_message_id = $1
               AND delivery_status IN ('sent', 'pending', 'accepted', 'delivery_delayed', 'delivered')`,
            [messageId, event.type]
          );
        }
        if (providerEmailId || messageId) {
          await client.query(
            `UPDATE public.email_outbox
             SET delivery_status = 'bounced',
                 last_error = $3,
                 updated_at = NOW()
             WHERE (($1::text IS NOT NULL AND provider_message_id = $1)
                 OR ($2::text IS NOT NULL AND rfc_message_id = $2))
               AND delivery_status IN ('pending', 'accepted', 'delivery_delayed', 'delivered')`,
            [providerEmailId, messageId, event.type]
          );
        }
      } else if (event.type === "email.complained") {
        if (messageId) {
          await client.query(
            `UPDATE public.messages
             SET delivery_status = 'complained', error_message = $2
             WHERE external_message_id = $1
               AND delivery_status IN ('sent', 'pending', 'accepted', 'delivery_delayed', 'delivered', 'bounced')`,
            [messageId, event.type]
          );
        }
        if (providerEmailId || messageId) {
          await client.query(
            `UPDATE public.email_outbox
             SET delivery_status = 'complained',
                 last_error = $3,
                 updated_at = NOW()
             WHERE (($1::text IS NOT NULL AND provider_message_id = $1)
                 OR ($2::text IS NOT NULL AND rfc_message_id = $2))
               AND delivery_status IN ('pending', 'accepted', 'delivery_delayed', 'delivered', 'bounced')`,
            [providerEmailId, messageId, event.type]
          );
        }
      } else if (event.type === "email.received" && event.data && fetchedInbound) {
        const fromRaw = event.data.from || "";
        const fromEmail = normalizeEmail(fromRaw.match(/<(.+)>/)?.[1] || fromRaw);
        const businessEmail = normalizeEmail(env.BUSINESS_EMAIL);
        const direction = fromEmail === businessEmail ? "outbound" : "inbound";

        ingestResult = await ingestSynchronizedEmailInTx(client, direction, "resend_webhook", {
          uid: 0,
          messageId:
            fetchedInbound.emailHeaders["message-id"] ||
            `<resend-${event.data.email_id || crypto.randomUUID()}@exclusivecleaningsolutions.co.uk>`,
          inReplyTo: fetchedInbound.emailHeaders["in-reply-to"] || null,
          references: fetchedInbound.emailHeaders.references
            ? fetchedInbound.emailHeaders.references.split(/\s+/)
            : [],
          fromEmail,
          fromName: fromRaw.split("<")[0].trim() || fromEmail,
          toEmails: (event.data.to || []).map(normalizeEmail),
          subject: event.data.subject || "(No Subject)",
          text: fetchedInbound.emailText,
          html: fetchedInbound.emailHtml,
          sentAt: new Date(),
        });
      }

      if (svixId) {
        await client.query(
          `INSERT INTO public.resend_webhook_events (
             svix_id, event_type, provider_email_id, rfc_message_id, svix_timestamp, metadata
           ) VALUES ($1, $2, $3, $4, $5, $6::jsonb)
           ON CONFLICT (svix_id) DO NOTHING`,
          [
            svixId,
            event.type || "unknown",
            providerEmailId,
            messageId,
            eventTimestamp,
            JSON.stringify(sanitizedMetadata),
          ]
        );
      }

      return { duplicate: false, ingestResult };
    });

    if (!outcome.duplicate && outcome.ingestResult) {
      if (outcome.ingestResult.notification) {
        try {
          broadcastAdminEvent("notification", outcome.ingestResult.notification, null);
        } catch {
          // Non-fatal SSE broadcast failure after DB commit
        }
      }
      if (outcome.ingestResult.broadcastPayload) {
        try {
          broadcastAdminEvent("message_synced", outcome.ingestResult.broadcastPayload);
        } catch {
          // Non-fatal SSE broadcast failure after DB commit
        }
      }
    }

    res.status(200).json({ received: true, duplicate: outcome.duplicate });
  } catch (err) {
    next(err);
  }
}
