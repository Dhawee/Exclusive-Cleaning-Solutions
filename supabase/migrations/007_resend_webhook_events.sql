-- 007_resend_webhook_events.sql
-- Additive, non-destructive, transactional migration for:
-- Durable Resend/Svix webhook event deduplication and minimized audit metadata.

BEGIN;

CREATE TABLE IF NOT EXISTS public.resend_webhook_events (
  svix_id TEXT PRIMARY KEY,
  event_type TEXT NOT NULL,
  provider_email_id TEXT,
  rfc_message_id TEXT,
  svix_timestamp TIMESTAMPTZ NOT NULL,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  processed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_resend_webhook_events_processed_at
  ON public.resend_webhook_events (processed_at DESC);

ALTER TABLE public.resend_webhook_events ENABLE ROW LEVEL SECURITY;

COMMIT;
