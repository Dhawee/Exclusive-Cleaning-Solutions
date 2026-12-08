-- 006_quote_idempotency_and_outbox.sql
-- Additive, non-destructive, transactional migration for:
-- 1. Quote submission idempotency (prevents duplicate quotes on network timeout/retry)
-- 2. Database-backed transactional email outbox (decouples email delivery from HTTP response)

BEGIN;

CREATE TABLE IF NOT EXISTS public.quote_idempotency_keys (
  idempotency_key TEXT PRIMARY KEY,
  quote_id UUID REFERENCES public.quote_requests(id) ON DELETE SET NULL,
  quote_reference TEXT NOT NULL,
  booking_reference TEXT,
  response_payload JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_quote_idempotency_created_at
  ON public.quote_idempotency_keys (created_at DESC);

CREATE TABLE IF NOT EXISTS public.email_outbox (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  dedupe_key TEXT NOT NULL UNIQUE,
  email_type TEXT NOT NULL,
  recipient_email TEXT NOT NULL,
  subject TEXT NOT NULL,
  payload JSONB NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'processing', 'sent', 'failed')),
  delivery_status TEXT NOT NULL DEFAULT 'pending' CHECK (
    delivery_status IN ('pending', 'accepted', 'delivered', 'delivery_delayed', 'bounced', 'complained', 'failed')
  ),
  attempts INTEGER NOT NULL DEFAULT 0,
  max_attempts INTEGER NOT NULL DEFAULT 5,
  next_attempt_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_error TEXT,
  provider_message_id TEXT,
  rfc_message_id TEXT,
  sent_at TIMESTAMPTZ,
  delivered_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_email_outbox_pending
  ON public.email_outbox (status, next_attempt_at)
  WHERE status IN ('pending', 'processing');

CREATE INDEX IF NOT EXISTS idx_email_outbox_provider_msg
  ON public.email_outbox (provider_message_id)
  WHERE provider_message_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_email_outbox_rfc_msg
  ON public.email_outbox (rfc_message_id)
  WHERE rfc_message_id IS NOT NULL;

ALTER TABLE public.quote_idempotency_keys ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.email_outbox ENABLE ROW LEVEL SECURITY;

COMMIT;
