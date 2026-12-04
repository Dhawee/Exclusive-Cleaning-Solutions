-- Migration 003: Concurrency-safe yearly serial reference system (ECS-REQ-YYYY-NNNNNN / ECS-BK-YYYY-NNNNNN)
-- Ensures uniqueness, immutability, non-reuse after deletion/archival, and quote-to-booking reference preservation.

CREATE TABLE IF NOT EXISTS public.reference_sequences (
  prefix TEXT NOT NULL,
  year INTEGER NOT NULL,
  last_number BIGINT NOT NULL DEFAULT 0,
  PRIMARY KEY (prefix, year)
);

ALTER TABLE public.reference_sequences ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.next_ecs_reference(p_prefix TEXT)
RETURNS TEXT
LANGUAGE plpgsql
AS $$
DECLARE
  v_year INTEGER := EXTRACT(YEAR FROM CURRENT_DATE)::INTEGER;
  v_next BIGINT;
BEGIN
  INSERT INTO public.reference_sequences (prefix, year, last_number)
  VALUES (p_prefix, v_year, 1)
  ON CONFLICT (prefix, year) DO UPDATE
    SET last_number = public.reference_sequences.last_number + 1
  RETURNING last_number INTO v_next;

  RETURN p_prefix || '-' || v_year::TEXT || '-' || LPAD(v_next::TEXT, 6, '0');
END;
$$;

-- Add reference_code to conversations (for direct messages / general enquiries)
ALTER TABLE public.conversations
  ADD COLUMN IF NOT EXISTS reference_code TEXT UNIQUE;

CREATE INDEX IF NOT EXISTS idx_conversations_reference_code
  ON public.conversations (reference_code);

-- Preserve original quote request reference on bookings
ALTER TABLE public.bookings
  ADD COLUMN IF NOT EXISTS quote_reference TEXT;

CREATE INDEX IF NOT EXISTS idx_bookings_quote_reference
  ON public.bookings (quote_reference);

-- Immutability trigger: prevent customers or admins from altering reference_code after creation
CREATE OR REPLACE FUNCTION public.prevent_reference_code_change()
RETURNS TRIGGER AS $$
BEGIN
  IF OLD.reference_code IS NOT NULL AND NEW.reference_code IS DISTINCT FROM OLD.reference_code THEN
    RAISE EXCEPTION 'REFERENCE_IMMUTABLE: reference_code cannot be modified once assigned.';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_quote_requests_immutable_ref ON public.quote_requests;
CREATE TRIGGER trg_quote_requests_immutable_ref
  BEFORE UPDATE ON public.quote_requests
  FOR EACH ROW EXECUTE FUNCTION public.prevent_reference_code_change();

DROP TRIGGER IF EXISTS trg_bookings_immutable_ref ON public.bookings;
CREATE TRIGGER trg_bookings_immutable_ref
  BEFORE UPDATE ON public.bookings
  FOR EACH ROW EXECUTE FUNCTION public.prevent_reference_code_change();

DROP TRIGGER IF EXISTS trg_conversations_immutable_ref ON public.conversations;
CREATE TRIGGER trg_conversations_immutable_ref
  BEFORE UPDATE ON public.conversations
  FOR EACH ROW EXECUTE FUNCTION public.prevent_reference_code_change();
