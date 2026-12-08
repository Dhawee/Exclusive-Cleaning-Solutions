import { PoolClient } from "pg";
import { ImapFlow } from "imapflow";
import { simpleParser } from "mailparser";
import { env } from "../config/env";
import { query, withTransaction } from "../config/database";
import { upsertCustomer } from "./customerService";
import { broadcastAdminEvent, createNotificationInTx } from "./notificationService";
import { normalizeEmail } from "../utils/references";

let syncRunning = false;

interface ParsedEmailData {
  uid: number;
  messageId: string;
  inReplyTo: string | null;
  references: string[];
  fromEmail: string;
  fromName: string;
  toEmails: string[];
  subject: string;
  text: string;
  html: string | null;
  sentAt: Date;
}

function extractEmailList(addressObj: unknown): { email: string; name: string }[] {
  if (!addressObj || typeof addressObj !== "object") return [];
  const val = (addressObj as { value?: Array<{ address?: string; name?: string }> }).value;
  if (!Array.isArray(val)) return [];
  return val
    .filter((item) => Boolean(item.address))
    .map((item) => ({
      email: normalizeEmail(item.address as string),
      name: item.name || (item.address as string),
    }));
}

async function resolveConversationForExternalEmail(
  direction: "inbound" | "outbound",
  parsed: ParsedEmailData,
  dbClient?: PoolClient
): Promise<{ customerId: string; conversationId: string; quoteRequestId: string | null } | null> {
  const exec = dbClient ? dbClient.query.bind(dbClient) : query;
  // 1. Try matching by In-Reply-To / References against existing messages or conversations
  const threadIds = [parsed.inReplyTo, ...parsed.references].filter((id): id is string => Boolean(id));
  if (threadIds.length > 0) {
    const byMsg = await exec<{ conversation_id: string; customer_id: string }>(
      `SELECT conversation_id, customer_id FROM public.messages
       WHERE external_message_id = ANY($1::text[])
       ORDER BY created_at DESC LIMIT 1`,
      [threadIds]
    );
    if (byMsg.rows[0]) {
      return {
        customerId: byMsg.rows[0].customer_id,
        conversationId: byMsg.rows[0].conversation_id,
        quoteRequestId: null,
      };
    }

    const byConv = await exec<{ id: string; customer_id: string; quote_request_id: string | null }>(
      `SELECT id, customer_id, quote_request_id FROM public.conversations
       WHERE email_thread_id = ANY($1::text[])
       LIMIT 1`,
      [threadIds]
    );
    if (byConv.rows[0]) {
      return {
        customerId: byConv.rows[0].customer_id,
        conversationId: byConv.rows[0].id,
        quoteRequestId: byConv.rows[0].quote_request_id,
      };
    }
  }

  // 2. Try matching [ECS-REQ-YYYY-NNNNNN], [ECS-BK-YYYY-NNNNNN], or legacy [ECS-XXXXXX] in subject
  const reqMatch = parsed.subject.match(/\[(ECS-REQ-\d{4}-\d{6}|ECS-\d+)\]/i);
  if (reqMatch) {
    const refUpper = reqMatch[1].toUpperCase();
    const quoteRes = await exec<{ id: string; customer_id: string }>(
      `SELECT id, customer_id FROM public.quote_requests WHERE reference_code = $1 LIMIT 1`,
      [refUpper]
    );
    if (quoteRes.rows[0]) {
      const convRes = await exec<{ id: string }>(
        `SELECT id FROM public.conversations WHERE quote_request_id = $1 ORDER BY last_message_at DESC LIMIT 1`,
        [quoteRes.rows[0].id]
      );
      if (convRes.rows[0]) {
        return {
          customerId: quoteRes.rows[0].customer_id,
          conversationId: convRes.rows[0].id,
          quoteRequestId: quoteRes.rows[0].id,
        };
      }
    }

    const convByRef = await exec<{ id: string; customer_id: string; quote_request_id: string | null }>(
      `SELECT id, customer_id, quote_request_id FROM public.conversations WHERE reference_code = $1 LIMIT 1`,
      [refUpper]
    );
    if (convByRef.rows[0]) {
      return {
        customerId: convByRef.rows[0].customer_id,
        conversationId: convByRef.rows[0].id,
        quoteRequestId: convByRef.rows[0].quote_request_id,
      };
    }
  }

  const msgMatch = parsed.subject.match(/\[MSG-([A-F0-9]{8})\]/i);
  if (msgMatch) {
    const convRes = await exec<{ id: string; customer_id: string }>(
      `SELECT id, customer_id FROM public.conversations WHERE UPPER(LEFT(id::text, 8)) = $1 LIMIT 1`,
      [msgMatch[1].toUpperCase()]
    );
    if (convRes.rows[0]) {
      return {
        customerId: convRes.rows[0].customer_id,
        conversationId: convRes.rows[0].id,
        quoteRequestId: null,
      };
    }
  }

  // 3. Match by customer email address (for outbound Sent items -> look at 'to'; for inbound -> look at 'from')
  const businessEmail = normalizeEmail(env.BUSINESS_EMAIL);
  const candidateEmail =
    direction === "outbound"
      ? parsed.toEmails.find((e) => e !== businessEmail)
      : parsed.fromEmail !== businessEmail
        ? parsed.fromEmail
        : null;

  if (!candidateEmail) return null;

  const customer = await upsertCustomer(
    {
      fullName: direction === "inbound" ? parsed.fromName : candidateEmail.split("@")[0],
      email: candidateEmail,
      source: "email",
    },
    dbClient
  );

  // Find latest active email/website/quote conversation for this customer, or create a new email conversation
  const existingConv = await exec<{ id: string; quote_request_id: string | null }>(
    `SELECT id, quote_request_id FROM public.conversations
     WHERE customer_id = $1 AND channel IN ('email', 'quote_thread', 'website_message')
     ORDER BY last_message_at DESC LIMIT 1`,
    [customer.id]
  );

  if (existingConv.rows[0]) {
    return {
      customerId: customer.id,
      conversationId: existingConv.rows[0].id,
      quoteRequestId: existingConv.rows[0].quote_request_id,
    };
  }

  const newConv = await exec<{ id: string }>(
    `INSERT INTO public.conversations (customer_id, channel, subject, status, email_thread_id, last_message_preview, last_message_at)
     VALUES ($1, 'email', $2, $3, $4, $5, $6)
     RETURNING id`,
    [
      customer.id,
      parsed.subject || "(No Subject)",
      direction === "inbound" ? "unread" : "replied",
      parsed.messageId,
      parsed.text.slice(0, 180),
      parsed.sentAt,
    ]
  );

  return {
    customerId: customer.id,
    conversationId: newConv.rows[0].id,
    quoteRequestId: null,
  };
}

export interface IngestEmailTxResult {
  messageInserted: boolean;
  notification: Record<string, unknown> | null;
  broadcastPayload: { conversationId: string; direction: "inbound" | "outbound"; sourceSystem: string } | null;
}

export async function ingestSynchronizedEmailInTx(
  client: PoolClient,
  direction: "inbound" | "outbound",
  sourceSystem: "zoho_imap_inbox" | "zoho_mail_external" | "resend_webhook",
  parsed: ParsedEmailData
): Promise<IngestEmailTxResult> {
  await client.query(`SELECT pg_advisory_xact_lock(hashtext($1))`, [`email_ingest:${parsed.messageId}`]);

  const existing = await client.query<{ id: string; conversation_id: string; customer_id: string }>(
    `SELECT id, conversation_id, customer_id FROM public.messages
     WHERE channel = 'email' AND external_message_id = $1 LIMIT 1`,
    [parsed.messageId]
  );

  let target: { customerId: string; conversationId: string; quoteRequestId: string | null } | null = null;
  let messageInserted = false;

  if (existing.rows[0]) {
    target = {
      customerId: existing.rows[0].customer_id,
      conversationId: existing.rows[0].conversation_id,
      quoteRequestId: null,
    };
  } else {
    target = await resolveConversationForExternalEmail(direction, parsed, client);
    if (!target) {
      return { messageInserted: false, notification: null, broadcastPayload: null };
    }

    const insRes = await client.query<{ id: string }>(
      `INSERT INTO public.messages (
        conversation_id, customer_id, channel, direction, sender_type,
        source_system, from_address, to_address, subject, body_text, body_html,
        external_message_id, in_reply_to_id, delivery_status, sent_at
      ) VALUES ($1, $2, 'email', $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
      ON CONFLICT (channel, external_message_id) WHERE external_message_id IS NOT NULL DO NOTHING
      RETURNING id`,
      [
        target.conversationId,
        target.customerId,
        direction,
        direction === "inbound" ? "customer" : "admin",
        sourceSystem,
        parsed.fromEmail,
        parsed.toEmails.join(", "),
        parsed.subject,
        parsed.text || "(Empty email body)",
        parsed.html,
        parsed.messageId,
        parsed.inReplyTo,
        direction === "inbound" ? "received" : "sent",
        parsed.sentAt,
      ]
    );

    messageInserted = insRes.rows.length > 0;

    if (messageInserted) {
      if (direction === "outbound") {
        await client.query(
          `UPDATE public.conversations
           SET status = 'replied',
               unread_count = 0,
               last_admin_reply_at = $2,
               last_message_at = GREATEST(last_message_at, $2),
               last_message_preview = $3
           WHERE id = $1`,
          [target.conversationId, parsed.sentAt, (parsed.text || "").slice(0, 180)]
        );

        if (target.quoteRequestId) {
          await client.query(
            `UPDATE public.quote_requests
             SET last_responded_at = $2,
                 status = CASE WHEN status IN ('new', 'pending', 'reviewed') THEN 'awaiting_customer' ELSE status END
             WHERE id = $1`,
            [target.quoteRequestId, parsed.sentAt]
          );
        }
      } else {
        await client.query(
          `UPDATE public.conversations
           SET status = 'unread',
               unread_count = unread_count + 1,
               last_customer_message_at = $2,
               last_message_at = GREATEST(last_message_at, $2),
               last_message_preview = $3
           WHERE id = $1`,
          [target.conversationId, parsed.sentAt, (parsed.text || "").slice(0, 180)]
        );
      }
    }
  }

  const notification = await createNotificationInTx(client, {
    type: direction === "inbound" ? "email_reply" : "admin_reply",
    title:
      direction === "inbound"
        ? `Customer Email Reply from ${parsed.fromName}`
        : `External Business Email Reply Synced`,
    body: `${parsed.subject}: ${(parsed.text || "").slice(0, 120)}`,
    recordType: "message",
    recordId: target.conversationId,
    customerId: target.customerId,
    dedupeKey: `email_msg:${parsed.messageId}`,
  });

  return {
    messageInserted,
    notification,
    broadcastPayload:
      messageInserted || notification
        ? { conversationId: target.conversationId, direction, sourceSystem }
        : null,
  };
}

export async function ingestSynchronizedEmail(
  direction: "inbound" | "outbound",
  sourceSystem: "zoho_imap_inbox" | "zoho_mail_external" | "resend_webhook",
  parsed: ParsedEmailData
): Promise<boolean> {
  const result = await withTransaction((client) =>
    ingestSynchronizedEmailInTx(client, direction, sourceSystem, parsed)
  );

  if (result.notification) {
    try {
      broadcastAdminEvent("notification", result.notification, null);
    } catch {
      // Non-fatal SSE broadcast failure
    }
  }

  if (result.broadcastPayload) {
    try {
      broadcastAdminEvent("message_synced", result.broadcastPayload);
    } catch {
      // Non-fatal SSE broadcast failure
    }
  }

  return result.messageInserted;
}

async function syncImapMailbox(
  client: ImapFlow,
  folderPath: string,
  providerKey: "zoho_imap_inbox" | "zoho_imap_sent",
  direction: "inbound" | "outbound"
): Promise<{ syncedCount: number; lastUid: number }> {
  const stateRes = await query<{ last_uid: string }>(
    `SELECT last_uid FROM public.sync_state WHERE provider = $1`,
    [providerKey]
  );
  let lastUid = Number(stateRes.rows[0]?.last_uid || 0);
  let syncedCount = 0;

  const lock = await client.getMailboxLock(folderPath);
  try {
    const startUid = lastUid > 0 ? lastUid + 1 : 1;
    // If first run, only sync last 25 messages to avoid flooding old archives
    const searchRange = lastUid > 0 ? `${startUid}:*` : "1:*";
    const rawUids = await client.search({ uid: searchRange }, { uid: true });
    const uids = Array.isArray(rawUids) ? rawUids : [];
    const targetUids = lastUid > 0 ? uids : uids.slice(-25);

    for (const uid of targetUids) {
      if (uid <= lastUid) continue;
      const msg = await client.fetchOne(String(uid), { source: true, uid: true }, { uid: true });
      if (msg && msg.source) {
        const parsed = await simpleParser(msg.source);
        const fromList = extractEmailList(parsed.from);
        const toList = extractEmailList(parsed.to);
        const rfcId = parsed.messageId || `<zoho-uid-${providerKey}-${uid}@exclusivecleaningsolutions.co.uk>`;
        const refs = Array.isArray(parsed.references)
          ? parsed.references
          : parsed.references
            ? [parsed.references]
            : [];

        const inserted = await ingestSynchronizedEmail(
          direction,
          direction === "outbound" ? "zoho_mail_external" : "zoho_imap_inbox",
          {
            uid,
            messageId: rfcId,
            inReplyTo: parsed.inReplyTo || null,
            references: refs,
            fromEmail: fromList[0]?.email || normalizeEmail(env.BUSINESS_EMAIL),
            fromName: fromList[0]?.name || "Customer",
            toEmails: toList.map((t) => t.email),
            subject: parsed.subject || "(No Subject)",
            text: parsed.text || "",
            html: typeof parsed.html === "string" ? parsed.html : null,
            sentAt: parsed.date || new Date(),
          }
        );
        if (inserted) syncedCount += 1;
      }
      if (uid > lastUid) lastUid = uid;
    }

    await query(
      `UPDATE public.sync_state
       SET last_uid = $2, last_synced_at = NOW(), last_error = NULL, updated_at = NOW()
       WHERE provider = $1`,
      [providerKey, lastUid]
    );
  } finally {
    lock.release();
  }

  return { syncedCount, lastUid };
}

export async function runZohoImapSync(): Promise<{
  enabled: boolean;
  inboxSynced: number;
  sentSynced: number;
  error?: string;
}> {
  if (!env.ZOHO_IMAP_ENABLED || !env.ZOHO_IMAP_USER || !env.ZOHO_IMAP_PASSWORD) {
    return { enabled: false, inboxSynced: 0, sentSynced: 0 };
  }
  if (syncRunning) {
    return { enabled: true, inboxSynced: 0, sentSynced: 0 };
  }

  syncRunning = true;
  const client = new ImapFlow({
    host: env.ZOHO_IMAP_HOST,
    port: env.ZOHO_IMAP_PORT,
    secure: true,
    auth: {
      user: env.ZOHO_IMAP_USER,
      pass: env.ZOHO_IMAP_PASSWORD,
    },
    logger: false,
  });

  try {
    await client.connect();
    const inbox = await syncImapMailbox(client, env.ZOHO_IMAP_INBOX_FOLDER, "zoho_imap_inbox", "inbound");
    const sent = await syncImapMailbox(client, env.ZOHO_IMAP_SENT_FOLDER, "zoho_imap_sent", "outbound");
    return {
      enabled: true,
      inboxSynced: inbox.syncedCount,
      sentSynced: sent.syncedCount,
    };
  } catch (error) {
    const msg = error instanceof Error ? error.message : "Zoho IMAP sync failed";
    await query(
      `UPDATE public.sync_state SET last_error = $1, updated_at = NOW() WHERE provider IN ('zoho_imap_inbox', 'zoho_imap_sent')`,
      [msg]
    ).catch(() => {});
    return { enabled: true, inboxSynced: 0, sentSynced: 0, error: msg };
  } finally {
    await client.logout().catch(() => {});
    syncRunning = false;
  }
}
