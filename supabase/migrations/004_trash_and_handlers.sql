-- Exclusive Cleaning Solutions — Migration 004
-- Collaborative Request Handling History, Soft-Delete / Trash Support, and Safe Admin Deletion

-- 1. Preserve internal notes when an administrator is permanently deleted
ALTER TABLE public.internal_notes
  ADD COLUMN IF NOT EXISTS author_name_snapshot TEXT;

UPDATE public.internal_notes n
SET author_name_snapshot = a.full_name
FROM public.administrators a
WHERE n.author_admin_id = a.id
  AND n.author_name_snapshot IS NULL;

ALTER TABLE public.internal_notes
  ALTER COLUMN author_admin_id DROP NOT NULL;

DO $$
DECLARE
  fk_name TEXT;
BEGIN
  SELECT tc.constraint_name INTO fk_name
  FROM information_schema.table_constraints tc
  JOIN information_schema.key_column_usage kcu
    ON tc.constraint_name = kcu.constraint_name
   AND tc.table_schema = kcu.table_schema
  WHERE tc.table_schema = 'public'
    AND tc.table_name = 'internal_notes'
    AND tc.constraint_type = 'FOREIGN KEY'
    AND kcu.column_name = 'author_admin_id';

  IF fk_name IS NOT NULL THEN
    EXECUTE format('ALTER TABLE public.internal_notes DROP CONSTRAINT %I', fk_name);
  END IF;
END $$;

ALTER TABLE public.internal_notes
  ADD CONSTRAINT internal_notes_author_admin_id_fkey
  FOREIGN KEY (author_admin_id) REFERENCES public.administrators(id) ON DELETE SET NULL;

-- 2. Soft-delete (Trash) columns across core admin-managed tables
ALTER TABLE public.administrators
  ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS deleted_by UUID REFERENCES public.administrators(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS deleted_by_name TEXT;

ALTER TABLE public.customers
  ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS deleted_by UUID REFERENCES public.administrators(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS deleted_by_name TEXT;

ALTER TABLE public.quote_requests
  ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS deleted_by UUID REFERENCES public.administrators(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS deleted_by_name TEXT;

ALTER TABLE public.bookings
  ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS deleted_by UUID REFERENCES public.administrators(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS deleted_by_name TEXT;

ALTER TABLE public.conversations
  ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS deleted_by UUID REFERENCES public.administrators(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS deleted_by_name TEXT;

ALTER TABLE public.notifications
  ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS deleted_by UUID REFERENCES public.administrators(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS deleted_by_name TEXT;

CREATE INDEX IF NOT EXISTS idx_admins_deleted_at ON public.administrators(deleted_at);
CREATE INDEX IF NOT EXISTS idx_customers_deleted_at ON public.customers(deleted_at);
CREATE INDEX IF NOT EXISTS idx_quotes_deleted_at ON public.quote_requests(deleted_at);
CREATE INDEX IF NOT EXISTS idx_bookings_deleted_at ON public.bookings(deleted_at);
CREATE INDEX IF NOT EXISTS idx_conversations_deleted_at ON public.conversations(deleted_at);
CREATE INDEX IF NOT EXISTS idx_notifications_deleted_at ON public.notifications(deleted_at);

-- 3. Collaborative Multi-Admin Handling History (replaces restrictive single-owner assignment)
ALTER TABLE public.quote_requests
  ADD COLUMN IF NOT EXISTS last_handled_by_admin_id UUID REFERENCES public.administrators(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS last_handled_by_name TEXT,
  ADD COLUMN IF NOT EXISTS last_handled_at TIMESTAMPTZ;

ALTER TABLE public.bookings
  ADD COLUMN IF NOT EXISTS last_handled_by_admin_id UUID REFERENCES public.administrators(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS last_handled_by_name TEXT,
  ADD COLUMN IF NOT EXISTS last_handled_at TIMESTAMPTZ;

ALTER TABLE public.conversations
  ADD COLUMN IF NOT EXISTS last_handled_by_admin_id UUID REFERENCES public.administrators(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS last_handled_by_name TEXT,
  ADD COLUMN IF NOT EXISTS last_handled_at TIMESTAMPTZ;

CREATE TABLE IF NOT EXISTS public.request_handlers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  record_type TEXT NOT NULL CHECK (record_type IN ('quote', 'booking', 'conversation')),
  record_id UUID NOT NULL,
  admin_id UUID REFERENCES public.administrators(id) ON DELETE SET NULL,
  admin_name TEXT NOT NULL,
  action_summary TEXT NOT NULL DEFAULT 'Attended to request',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_request_handlers_lookup
  ON public.request_handlers(record_type, record_id, created_at DESC);

-- Backfill last_handled_by from any existing assigned_admin_id
UPDATE public.quote_requests q
SET last_handled_by_admin_id = q.assigned_admin_id,
    last_handled_by_name = a.full_name,
    last_handled_at = COALESCE(q.assigned_at, q.updated_at)
FROM public.administrators a
WHERE q.assigned_admin_id = a.id
  AND q.last_handled_by_name IS NULL;

UPDATE public.bookings b
SET last_handled_by_admin_id = b.assigned_admin_id,
    last_handled_by_name = a.full_name,
    last_handled_at = COALESCE(b.assigned_at, b.updated_at)
FROM public.administrators a
WHERE b.assigned_admin_id = a.id
  AND b.last_handled_by_name IS NULL;

UPDATE public.conversations c
SET last_handled_by_admin_id = c.assigned_admin_id,
    last_handled_by_name = a.full_name,
    last_handled_at = COALESCE(c.last_admin_reply_at, c.updated_at)
FROM public.administrators a
WHERE c.assigned_admin_id = a.id
  AND c.last_handled_by_name IS NULL;

-- 4. Store human-readable resource reference on audit logs (preserved even if record is deleted)
ALTER TABLE public.audit_logs
  ADD COLUMN IF NOT EXISTS resource_reference TEXT;

CREATE INDEX IF NOT EXISTS idx_audit_logs_resource_ref ON public.audit_logs(resource_reference);
