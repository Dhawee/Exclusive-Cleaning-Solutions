import crypto from "crypto";
import twilio from "twilio";
import { env } from "../config/env";
import { query, withTransaction } from "../config/database";
import { upsertCustomer } from "./customerService";
import { createNotification, broadcastAdminEvent } from "./notificationService";
import { normalizePhone } from "../utils/references";
import { AppError } from "../middleware/errorHandler";

export interface SendWhatsAppParams {
  customerId: string;
  toNumber: string;
  bodyText: string;
  templateName?: string;
  templateLanguage?: string;
  templateComponents?: unknown[];
  adminId: string;
  conversationId?: string;
}

export function verifyMetaSignature(rawBody: Buffer, signatureHeader: string | undefined): boolean {
  if (!env.META_APP_SECRET) return true; // If secret not configured yet, skip signature block in dev
  if (!signatureHeader || !signatureHeader.startsWith("sha256=")) return false;
  const expected = crypto
    .createHmac("sha256", env.META_APP_SECRET)
    .update(rawBody)
    .digest("hex");
  const actual = signatureHeader.slice(7);
  const bufA = Buffer.from(expected, "hex");
  const bufB = Buffer.from(actual, "hex");
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export async function sendWhatsAppMessage(params: SendWhatsAppParams) {
  const toE164 = normalizePhone(params.toNumber);
  const toDigits = toE164.replace(/^\+/, "");

  // Check WhatsApp 24-hour customer care window compliance unless sending an approved template
  if (!params.templateName) {
    const recentInbound = await query<{ sent_at: Date }>(
      `SELECT sent_at FROM public.messages
       WHERE customer_id = $1 AND channel = 'whatsapp' AND direction = 'inbound'
       ORDER BY sent_at DESC LIMIT 1`,
      [params.customerId]
    );
    const lastInbound = recentInbound.rows[0]?.sent_at;
    const within24h = lastInbound && Date.now() - new Date(lastInbound).getTime() <= 24 * 60 * 60 * 1000;

    // Also check opt-in flag if starting a fresh conversation without template
    const custRes = await query<{ whatsapp_opt_in: boolean }>(
      `SELECT whatsapp_opt_in FROM public.customers WHERE id = $1`,
      [params.customerId]
    );
    const optedIn = custRes.rows[0]?.whatsapp_opt_in ?? false;

    if (!within24h && !optedIn) {
      throw new AppError(
        "WhatsApp Business Policy: Outside the 24-hour customer reply window without customer opt-in, please send an approved WhatsApp Template message.",
        400,
        "WHATSAPP_TEMPLATE_REQUIRED"
      );
    }
  }

  let externalId: string | null = null;
  let deliveryStatus = "sent";
  let errorMessage: string | null = null;

  if (env.WHATSAPP_PROVIDER === "meta") {
    if (!env.META_WHATSAPP_ACCESS_TOKEN || !env.META_WHATSAPP_PHONE_NUMBER_ID) {
      deliveryStatus = "failed";
      errorMessage = "Meta WhatsApp Cloud API credentials are not configured.";
    } else {
      const payload = params.templateName
        ? {
            messaging_product: "whatsapp",
            to: toDigits,
            type: "template",
            template: {
              name: params.templateName,
              language: { code: params.templateLanguage || "en_GB" },
              components: params.templateComponents || [],
            },
          }
        : {
            messaging_product: "whatsapp",
            recipient_type: "individual",
            to: toDigits,
            type: "text",
            text: { preview_url: false, body: params.bodyText },
          };

      const resp = await fetch(
        `https://graph.facebook.com/v21.0/${env.META_WHATSAPP_PHONE_NUMBER_ID}/messages`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${env.META_WHATSAPP_ACCESS_TOKEN}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify(payload),
        }
      );
      const data = (await resp.json()) as {
        messages?: Array<{ id: string }>;
        error?: { message: string };
      };
      if (!resp.ok || data.error) {
        deliveryStatus = "failed";
        errorMessage = data.error?.message || `Meta WhatsApp API error (${resp.status})`;
      } else {
        externalId = data.messages?.[0]?.id || null;
      }
    }
  } else {
    // Twilio WhatsApp provider
    if (!env.TWILIO_ACCOUNT_SID || !env.TWILIO_AUTH_TOKEN || !env.TWILIO_WHATSAPP_FROM) {
      deliveryStatus = "failed";
      errorMessage = "Twilio WhatsApp credentials are not configured.";
    } else {
      try {
        const client = twilio(env.TWILIO_ACCOUNT_SID, env.TWILIO_AUTH_TOKEN);
        const msg = await client.messages.create({
          from: env.TWILIO_WHATSAPP_FROM.startsWith("whatsapp:")
            ? env.TWILIO_WHATSAPP_FROM
            : `whatsapp:${env.TWILIO_WHATSAPP_FROM}`,
          to: `whatsapp:${toE164}`,
          body: params.bodyText,
        });
        externalId = msg.sid;
      } catch (err) {
        deliveryStatus = "failed";
        errorMessage = err instanceof Error ? err.message : "Twilio WhatsApp send failed";
      }
    }
  }

  return withTransaction(async (client) => {
    let conversationId = params.conversationId;
    if (!conversationId) {
      const existing = await client.query<{ id: string }>(
        `SELECT id FROM public.conversations WHERE customer_id = $1 AND channel = 'whatsapp' ORDER BY last_message_at DESC LIMIT 1`,
        [params.customerId]
      );
      if (existing.rows[0]) {
        conversationId = existing.rows[0].id;
      } else {
        const created = await client.query<{ id: string }>(
          `INSERT INTO public.conversations (customer_id, channel, subject, status, last_message_preview)
           VALUES ($1, 'whatsapp', $2, 'replied', $3)
           RETURNING id`,
          [params.customerId, `WhatsApp (${toE164})`, params.bodyText.slice(0, 180)]
        );
        conversationId = created.rows[0].id;
      }
    }

    const msgRes = await client.query(
      `INSERT INTO public.messages (
        conversation_id, customer_id, channel, direction, sender_type, sender_admin_id,
        source_system, from_address, to_address, body_text, external_message_id,
        delivery_status, error_message, metadata
      ) VALUES ($1, $2, 'whatsapp', 'outbound', 'admin', $3, 'whatsapp_api', $4, $5, $6, $7, $8, $9, $10::jsonb)
      RETURNING *`,
      [
        conversationId,
        params.customerId,
        params.adminId,
        env.WHATSAPP_PROVIDER,
        toE164,
        params.bodyText,
        externalId,
        deliveryStatus,
        errorMessage,
        JSON.stringify({ templateName: params.templateName || null }),
      ]
    );

    await client.query(
      `UPDATE public.conversations
       SET status = 'replied', unread_count = 0, last_admin_reply_at = NOW(), last_message_at = NOW(),
           last_message_preview = $2
       WHERE id = $1`,
      [conversationId, params.bodyText.slice(0, 180)]
    );

    return { conversationId, message: msgRes.rows[0], deliveryStatus, errorMessage };
  });
}

export async function processIncomingWhatsAppMessage(params: {
  fromPhone: string;
  profileName: string;
  bodyText: string;
  externalMessageId: string;
  timestamp?: Date;
  rawPayload?: unknown;
}): Promise<void> {
  const normalizedPhone = normalizePhone(params.fromPhone.replace(/^whatsapp:/i, ""));
  const sentAt = params.timestamp || new Date();

  const existing = await query<{ id: string }>(
    `SELECT id FROM public.messages WHERE channel = 'whatsapp' AND external_message_id = $1 LIMIT 1`,
    [params.externalMessageId]
  );
  if (existing.rows.length > 0) return;

  const customer = await upsertCustomer({
    fullName: params.profileName || normalizedPhone,
    phone: normalizedPhone,
    whatsappNumber: normalizedPhone,
    whatsappOptIn: true,
    source: "whatsapp",
  });

  const convResult = await withTransaction(async (client) => {
    let convId: string;
    const convRes = await client.query<{ id: string }>(
      `SELECT id FROM public.conversations WHERE customer_id = $1 AND channel = 'whatsapp' ORDER BY last_message_at DESC LIMIT 1`,
      [customer.id]
    );
    if (convRes.rows[0]) {
      convId = convRes.rows[0].id;
    } else {
      const inserted = await client.query<{ id: string }>(
        `INSERT INTO public.conversations (customer_id, channel, subject, status, last_message_preview, last_message_at)
         VALUES ($1, 'whatsapp', $2, 'unread', $3, $4)
         RETURNING id`,
        [customer.id, `WhatsApp (${normalizedPhone})`, params.bodyText.slice(0, 180), sentAt]
      );
      convId = inserted.rows[0].id;
    }

    await client.query(
      `INSERT INTO public.messages (
        conversation_id, customer_id, channel, direction, sender_type,
        source_system, from_address, to_address, body_text, external_message_id,
        delivery_status, metadata, sent_at
      ) VALUES ($1, $2, 'whatsapp', 'inbound', 'customer', 'whatsapp_webhook', $3, $4, $5, $6, 'received', $7::jsonb, $8)
      ON CONFLICT (channel, external_message_id) WHERE external_message_id IS NOT NULL DO NOTHING`,
      [
        convId,
        customer.id,
        normalizedPhone,
        env.WHATSAPP_PROVIDER,
        params.bodyText,
        params.externalMessageId,
        JSON.stringify(params.rawPayload || {}),
        sentAt,
      ]
    );

    await client.query(
      `UPDATE public.conversations
       SET status = 'unread', unread_count = unread_count + 1,
           last_customer_message_at = $2, last_message_at = GREATEST(last_message_at, $2),
           last_message_preview = $3
       WHERE id = $1`,
      [convId, sentAt, params.bodyText.slice(0, 180)]
    );

    return convId;
  });

  await createNotification({
    type: "new_whatsapp",
    title: `New WhatsApp Message from ${customer.full_name}`,
    body: params.bodyText.slice(0, 140),
    recordType: "message",
    recordId: convResult,
    customerId: customer.id,
  });

  broadcastAdminEvent("whatsapp_message", {
    conversationId: convResult,
    customerId: customer.id,
  });
}

export async function updateWhatsAppDeliveryStatus(externalId: string, status: string, errorMessage?: string): Promise<void> {
  await query(
    `UPDATE public.messages
     SET delivery_status = $2, error_message = COALESCE($3, error_message)
     WHERE channel = 'whatsapp' AND external_message_id = $1`,
    [externalId, status, errorMessage || null]
  );
}
