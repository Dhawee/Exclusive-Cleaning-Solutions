import crypto from "crypto";
import { NextFunction, Request, Response } from "express";
import twilio from "twilio";
import { env } from "../config/env";
import { query } from "../config/database";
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
import { ingestSynchronizedEmail } from "../services/zohoSyncService";
import { normalizeEmail } from "../utils/references";

function validateTwilioSignature(req: Request): boolean {
  if (!env.TWILIO_VALIDATE_WEBHOOKS || !env.TWILIO_AUTH_TOKEN) return true;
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

// 7. Resend Email Delivery & Inbound Webhooks
export async function handleResendWebhook(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const rawBody = (req as Request & { rawBody?: Buffer }).rawBody;
    if (env.RESEND_WEBHOOK_SECRET && rawBody) {
      const svixSig = req.header("svix-signature");
      const svixId = req.header("svix-id");
      const svixTs = req.header("svix-timestamp");
      if (!svixSig || !svixId || !svixTs) {
        res.status(401).json({ success: false, message: "Missing webhook signature headers." });
        return;
      }
      const secretBytes = Buffer.from(env.RESEND_WEBHOOK_SECRET.replace(/^whsec_/, ""), "base64");
      const signedContent = `${svixId}.${svixTs}.${rawBody.toString("utf8")}`;
      const expected = crypto.createHmac("sha256", secretBytes).update(signedContent).digest("base64");
      const valid = svixSig.split(" ").some((part) => part.replace(/^v1,/, "") === expected);
      if (!valid) {
        res.status(401).json({ success: false, message: "Invalid Resend webhook signature." });
        return;
      }
    }

    const event = req.body as {
      type?: string;
      data?: {
        email_id?: string;
        from?: string;
        to?: string[];
        subject?: string;
        text?: string;
        html?: string;
        headers?: Record<string, string>;
      };
    };

    if (event.type === "email.delivered" && event.data?.headers?.["message-id"]) {
      await query(
        `UPDATE public.messages SET delivery_status = 'delivered' WHERE external_message_id = $1`,
        [event.data.headers["message-id"]]
      );
    } else if (
      (event.type === "email.bounced" || event.type === "email.delivery_delayed" || event.type === "email.complained") &&
      event.data?.headers?.["message-id"]
    ) {
      await query(
        `UPDATE public.messages SET delivery_status = 'failed', error_message = $2 WHERE external_message_id = $1`,
        [event.data.headers["message-id"], event.type]
      );
    } else if (event.type === "email.received" && event.data) {
      let emailText = event.data.text || "";
      let emailHtml = event.data.html || null;
      let emailHeaders = event.data.headers || {};

      // Resend Receiving webhooks omit body/attachments; fetch full email via Resend Receiving API when email_id is present
      if (!emailText && !emailHtml && event.data.email_id && env.RESEND_API_KEY) {
        try {
          const rResp = await fetch(`https://api.resend.com/emails/receiving/${encodeURIComponent(event.data.email_id)}`, {
            headers: { Authorization: `Bearer ${env.RESEND_API_KEY}` },
          });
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

      const fromRaw = event.data.from || "";
      const fromEmail = normalizeEmail(fromRaw.match(/<(.+)>/)?.[1] || fromRaw);
      const businessEmail = normalizeEmail(env.BUSINESS_EMAIL);
      const direction = fromEmail === businessEmail ? "outbound" : "inbound";

      await ingestSynchronizedEmail(direction, "resend_webhook", {
        uid: 0,
        messageId:
          emailHeaders["message-id"] ||
          `<resend-${event.data.email_id || crypto.randomUUID()}@exclusivecleaningsolutions.co.uk>`,
        inReplyTo: emailHeaders["in-reply-to"] || null,
        references: emailHeaders.references ? emailHeaders.references.split(/\s+/) : [],
        fromEmail,
        fromName: fromRaw.split("<")[0].trim() || fromEmail,
        toEmails: (event.data.to || []).map(normalizeEmail),
        subject: event.data.subject || "(No Subject)",
        text: emailText,
        html: emailHtml,
        sentAt: new Date(),
      });
    }

    res.status(200).json({ received: true });
  } catch (err) {
    next(err);
  }
}
