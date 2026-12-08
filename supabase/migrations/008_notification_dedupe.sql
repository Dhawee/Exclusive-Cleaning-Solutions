-- 008_notification_dedupe.sql
-- Additive, non-destructive, transactional migration for:
-- Idempotent notification creation (prevents duplicate admin notifications on retries).

BEGIN;

ALTER TABLE public.notifications
  ADD COLUMN IF NOT EXISTS dedupe_key TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS idx_notifications_dedupe_key
  ON public.notifications (dedupe_key)
  WHERE dedupe_key IS NOT NULL;

COMMIT;
