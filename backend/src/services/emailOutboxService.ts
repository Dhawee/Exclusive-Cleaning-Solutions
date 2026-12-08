import { PoolClient } from "pg";
import { query } from "../config/database";
import {
  SendEmailResult,
  isResendConfigured,
  sendBookingConfirmationEmail,
  sendCustomerQuoteConfirmationEmail,
  sendNewQuoteAdminAlert,
} from "./emailService";

export type OutboxEmailType =
  | "quote_admin_alert"
  | "quote_customer_confirmation"
  | "booking_confirmation";

export interface OutboxRow {
  id: string;
  dedupe_key: string;
  email_type: OutboxEmailType;
  recipient_email: string;
  subject: string;
  payload: Record<string, unknown>;
  attempts: number;
  max_attempts: number;
}

const BACKOFF_SECONDS = [30, 120, 600, 1800, 3600];

let flushInFlight = false;
let workerTimer: NodeJS.Timeout | null = null;

export async function enqueueOutboxEmail(
  client: Pick<PoolClient, "query">,
  params: {
    dedupeKey: string;
    emailType: OutboxEmailType;
    recipientEmail: string;
    subject: string;
    payload: Record<string, unknown>;
  }
): Promise<void> {
  await client.query(
    `INSERT INTO public.email_outbox (dedupe_key, email_type, recipient_email, subject, payload)
     VALUES ($1, $2, $3, $4, $5::jsonb)
     ON CONFLICT (dedupe_key) DO NOTHING`,
    [
      params.dedupeKey,
      params.emailType,
      params.recipientEmail,
      params.subject,
      JSON.stringify(params.payload),
    ]
  );
}

async function dispatchOutboxRow(row: OutboxRow): Promise<SendEmailResult> {
  const p = row.payload;
  if (row.email_type === "quote_admin_alert") {
    return sendNewQuoteAdminAlert({
      referenceCode: String(p.referenceCode || ""),
      customerName: String(p.customerName || ""),
      customerEmail: String(p.customerEmail || ""),
      customerPhone: String(p.customerPhone || ""),
      serviceType: String(p.serviceType || ""),
      postcode: String(p.postcode || ""),
      preferredDate: (p.preferredDate as string | null) ?? null,
      frequency: (p.frequency as string | null) ?? null,
      propertySize: (p.propertySize as string | null) ?? null,
      additionalDetails: (p.additionalDetails as string | null) ?? null,
      customMessageId: (p.customMessageId as string | undefined) || undefined,
      idempotencyKey: row.dedupe_key,
    });
  }

  if (row.email_type === "quote_customer_confirmation") {
    return sendCustomerQuoteConfirmationEmail({
      toCustomerEmail: String(p.toCustomerEmail || row.recipient_email),
      customerName: String(p.customerName || ""),
      referenceCode: String(p.referenceCode || ""),
      serviceType: String(p.serviceType || ""),
      postcode: String(p.postcode || ""),
      preferredDate: (p.preferredDate as string | null) ?? null,
      customMessageId: (p.customMessageId as string | undefined) || undefined,
      idempotencyKey: row.dedupe_key,
    });
  }

  if (row.email_type === "booking_confirmation") {
    const results = await sendBookingConfirmationEmail({
      toCustomerEmail: String(p.toCustomerEmail || row.recipient_email),
      customerName: String(p.customerName || ""),
      referenceCode: String(p.referenceCode || ""),
      serviceType: String(p.serviceType || ""),
      scheduledDate: String(p.scheduledDate || ""),
      startTime: String(p.startTime || ""),
      endTime: String(p.endTime || ""),
      postcode: String(p.postcode || ""),
      statusLabel: String(p.statusLabel || "New Booking"),
      idempotencyKey: row.dedupe_key,
    });
    const failed = results.find((r) => !r.sent);
    if (failed) return failed;
    return results[0];
  }

  throw new Error(`Unsupported email_outbox type: ${row.email_type}`);
}

export async function processPendingOutboxBatch(
  limit = 10,
  dispatcher?: (row: OutboxRow) => Promise<SendEmailResult>
): Promise<{ processed: number; sent: number; retried: number; failed: number }> {
  if (!dispatcher && !isResendConfigured()) {
    return { processed: 0, sent: 0, retried: 0, failed: 0 };
  }
  const activeDispatcher = dispatcher || dispatchOutboxRow;
  const claimed = await query<OutboxRow>(
    `WITH due AS (
       SELECT id
       FROM public.email_outbox
       WHERE (status = 'pending' AND next_attempt_at <= NOW())
          OR (status = 'processing' AND updated_at < NOW() - INTERVAL '2 minutes')
       ORDER BY created_at ASC
       LIMIT $1
       FOR UPDATE SKIP LOCKED
     )
     UPDATE public.email_outbox o
     SET status = 'processing',
         attempts = o.attempts + 1,
         updated_at = NOW()
     FROM due
     WHERE o.id = due.id
     RETURNING o.id, o.dedupe_key, o.email_type, o.recipient_email, o.subject, o.payload, o.attempts, o.max_attempts`,
    [limit]
  );

  let sent = 0;
  let retried = 0;
  let failed = 0;

  for (const row of claimed.rows) {
    try {
      const result = await activeDispatcher(row);
      if (result.deliveryMode === "local") {
        await query(
          `UPDATE public.email_outbox
           SET status = 'pending',
               attempts = GREATEST(0, attempts - 1),
               updated_at = NOW()
           WHERE id = $1`,
          [row.id]
        );
        continue;
      }
      if (result.sent) {
        await query(
          `UPDATE public.email_outbox
           SET status = 'sent',
               delivery_status = 'accepted',
               provider_message_id = $2,
               rfc_message_id = $3,
               sent_at = NOW(),
               last_error = NULL,
               updated_at = NOW()
           WHERE id = $1`,
          [row.id, result.providerId, result.rfcMessageId]
        );
        sent += 1;
      } else {
        const errorMsg = result.error || "Email provider returned an unsuccessful delivery status.";
        const exhausted = row.attempts >= row.max_attempts;
        if (exhausted) {
          await query(
            `UPDATE public.email_outbox
             SET status = 'failed', delivery_status = 'failed', last_error = $2, updated_at = NOW()
             WHERE id = $1`,
            [row.id, errorMsg]
          );
          await query(
            `INSERT INTO public.integration_events (provider, event_type, external_id, status, payload, error_message)
             VALUES ('resend_outbox', $1, $2, 'failed', $3::jsonb, $4)`,
            [row.email_type, row.dedupe_key, JSON.stringify({ recipient: row.recipient_email, attempts: row.attempts }), errorMsg]
          ).catch(() => {});
          failed += 1;
        } else {
          const delaySec = BACKOFF_SECONDS[Math.min(row.attempts - 1, BACKOFF_SECONDS.length - 1)];
          await query(
            `UPDATE public.email_outbox
             SET status = 'pending',
                 next_attempt_at = NOW() + ($2 || ' seconds')::interval,
                 last_error = $3,
                 updated_at = NOW()
             WHERE id = $1`,
            [row.id, String(delaySec), errorMsg]
          );
          retried += 1;
        }
      }
    } catch (err) {
      const errorMsg = err instanceof Error ? err.message : String(err);
      const exhausted = row.attempts >= row.max_attempts;
      if (exhausted) {
        await query(
          `UPDATE public.email_outbox
           SET status = 'failed', delivery_status = 'failed', last_error = $2, updated_at = NOW()
           WHERE id = $1`,
          [row.id, errorMsg]
        );
        failed += 1;
      } else {
        const delaySec = BACKOFF_SECONDS[Math.min(row.attempts - 1, BACKOFF_SECONDS.length - 1)];
        await query(
          `UPDATE public.email_outbox
           SET status = 'pending',
               next_attempt_at = NOW() + ($2 || ' seconds')::interval,
               last_error = $3,
               updated_at = NOW()
           WHERE id = $1`,
          [row.id, String(delaySec), errorMsg]
        );
        retried += 1;
      }
    }
  }

  return { processed: claimed.rows.length, sent, retried, failed };
}

export function triggerOutboxFlush(): void {
  if (!isResendConfigured() || flushInFlight) return;
  flushInFlight = true;
  setImmediate(() => {
    processPendingOutboxBatch(10)
      .catch((err) => {
        console.warn("[EmailOutbox] Immediate flush error:", err instanceof Error ? err.message : err);
      })
      .finally(() => {
        flushInFlight = false;
      });
  });
}

export function startOutboxWorker(intervalMs = 15000): void {
  if (!isResendConfigured() || workerTimer) return;
  workerTimer = setInterval(() => {
    if (flushInFlight) return;
    flushInFlight = true;
    processPendingOutboxBatch(10)
      .catch((err) => {
        console.warn("[EmailOutbox] Scheduled flush error:", err instanceof Error ? err.message : err);
      })
      .finally(() => {
        flushInFlight = false;
      });
  }, intervalMs);
  workerTimer.unref();
  triggerOutboxFlush();
}

export function stopOutboxWorker(): void {
  if (workerTimer) {
    clearInterval(workerTimer);
    workerTimer = null;
  }
}
