-- Exclusive Cleaning Solutions — Supabase PostgreSQL Schema
-- Migration 001: Core tables, constraints, indexes, triggers, and atomic booking RPC

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- Helper trigger function to maintain updated_at timestamps
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- ============================================================================
-- 1. ADMINISTRATORS & RBAC
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.administrators (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  full_name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  phone TEXT,
  password_hash TEXT,
  role_name TEXT NOT NULL DEFAULT 'Administrator',
  is_main_admin BOOLEAN NOT NULL DEFAULT FALSE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  invitation_token_hash TEXT,
  invitation_expires_at TIMESTAMPTZ,
  token_version INTEGER NOT NULL DEFAULT 1,
  last_login_at TIMESTAMPTZ,
  created_by UUID REFERENCES public.administrators(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_main_admin_always_active CHECK (NOT is_main_admin OR is_active = TRUE)
);

CREATE INDEX IF NOT EXISTS idx_administrators_email ON public.administrators (LOWER(email));
CREATE INDEX IF NOT EXISTS idx_administrators_active ON public.administrators (is_active);

CREATE TRIGGER trg_administrators_updated_at
  BEFORE UPDATE ON public.administrators
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE IF NOT EXISTS public.administrator_permissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  admin_id UUID NOT NULL REFERENCES public.administrators(id) ON DELETE CASCADE,
  permission_key TEXT NOT NULL,
  granted BOOLEAN NOT NULL DEFAULT TRUE,
  granted_by UUID REFERENCES public.administrators(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (admin_id, permission_key)
);

CREATE INDEX IF NOT EXISTS idx_admin_permissions_admin ON public.administrator_permissions (admin_id);

CREATE TRIGGER trg_admin_permissions_updated_at
  BEFORE UPDATE ON public.administrator_permissions
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE IF NOT EXISTS public.admin_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  admin_id UUID NOT NULL REFERENCES public.administrators(id) ON DELETE CASCADE,
  session_token_hash TEXT NOT NULL UNIQUE,
  ip_address TEXT,
  user_agent TEXT,
  expires_at TIMESTAMPTZ NOT NULL,
  revoked_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_admin_sessions_admin ON public.admin_sessions (admin_id);
CREATE INDEX IF NOT EXISTS idx_admin_sessions_expires ON public.admin_sessions (expires_at);

CREATE TABLE IF NOT EXISTS public.admin_password_otps (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  admin_id UUID NOT NULL REFERENCES public.administrators(id) ON DELETE CASCADE,
  otp_hash TEXT NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  max_attempts INTEGER NOT NULL DEFAULT 5,
  expires_at TIMESTAMPTZ NOT NULL,
  used_at TIMESTAMPTZ,
  invalidated_at TIMESTAMPTZ,
  requested_ip TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_admin_otps_admin_created ON public.admin_password_otps (admin_id, created_at DESC);

-- ============================================================================
-- 2. CUSTOMERS & CLEANING SERVICES
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.customers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  full_name TEXT NOT NULL,
  email TEXT UNIQUE,
  phone TEXT,
  whatsapp_number TEXT,
  postcode TEXT,
  address_line TEXT,
  property_type TEXT,
  property_size TEXT,
  privacy_consent BOOLEAN NOT NULL DEFAULT TRUE,
  marketing_consent BOOLEAN NOT NULL DEFAULT FALSE,
  whatsapp_opt_in BOOLEAN NOT NULL DEFAULT FALSE,
  whatsapp_opt_in_at TIMESTAMPTZ,
  source TEXT NOT NULL DEFAULT 'website',
  is_archived BOOLEAN NOT NULL DEFAULT FALSE,
  created_by UUID REFERENCES public.administrators(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_customers_email ON public.customers (LOWER(email));
CREATE INDEX IF NOT EXISTS idx_customers_phone ON public.customers (phone);
CREATE INDEX IF NOT EXISTS idx_customers_whatsapp ON public.customers (whatsapp_number);
CREATE INDEX IF NOT EXISTS idx_customers_name ON public.customers (full_name);

CREATE TRIGGER trg_customers_updated_at
  BEFORE UPDATE ON public.customers
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE IF NOT EXISTS public.cleaning_services (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  category TEXT NOT NULL CHECK (category IN ('domestic', 'commercial', 'specialist')),
  short_description TEXT,
  pricing_note TEXT,
  base_duration_minutes INTEGER NOT NULL DEFAULT 120,
  base_price_gbp NUMERIC(10, 2),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TRIGGER trg_cleaning_services_updated_at
  BEFORE UPDATE ON public.cleaning_services
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ============================================================================
-- 3. CUSTOM REQUEST STATUSES & WORKFLOWS
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.request_statuses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  record_type TEXT NOT NULL CHECK (record_type IN ('quote', 'booking', 'message', 'service')),
  code TEXT NOT NULL,
  label TEXT NOT NULL,
  color_hex TEXT NOT NULL DEFAULT '#28ABE3',
  badge_bg TEXT NOT NULL DEFAULT '#EFF6FF',
  badge_text TEXT NOT NULL DEFAULT '#1E40AF',
  description TEXT,
  is_system BOOLEAN NOT NULL DEFAULT FALSE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  is_default BOOLEAN NOT NULL DEFAULT FALSE,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_by UUID REFERENCES public.administrators(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (record_type, code)
);

CREATE INDEX IF NOT EXISTS idx_request_statuses_type_order ON public.request_statuses (record_type, sort_order);

CREATE TRIGGER trg_request_statuses_updated_at
  BEFORE UPDATE ON public.request_statuses
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ============================================================================
-- 4. QUOTE REQUESTS
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.quote_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  reference_code TEXT NOT NULL UNIQUE,
  customer_id UUID NOT NULL REFERENCES public.customers(id) ON DELETE RESTRICT,
  service_id UUID REFERENCES public.cleaning_services(id) ON DELETE SET NULL,
  service_type TEXT NOT NULL,
  property_type TEXT,
  postcode TEXT NOT NULL,
  preferred_date DATE,
  preferred_time_slot TEXT,
  frequency TEXT,
  property_size TEXT,
  additional_details TEXT,
  estimated_hours NUMERIC(6, 2),
  estimated_price_min NUMERIC(10, 2),
  estimated_price_max NUMERIC(10, 2),
  quoted_amount_gbp NUMERIC(10, 2),
  status TEXT NOT NULL DEFAULT 'new',
  assigned_admin_id UUID REFERENCES public.administrators(id) ON DELETE SET NULL,
  assigned_at TIMESTAMPTZ,
  assigned_by UUID REFERENCES public.administrators(id) ON DELETE SET NULL,
  follow_up_at TIMESTAMPTZ,
  follow_up_note TEXT,
  created_by_admin_id UUID REFERENCES public.administrators(id) ON DELETE SET NULL,
  privacy_consent BOOLEAN NOT NULL DEFAULT TRUE,
  marketing_consent BOOLEAN NOT NULL DEFAULT FALSE,
  last_responded_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_quote_requests_customer ON public.quote_requests (customer_id);
CREATE INDEX IF NOT EXISTS idx_quote_requests_status ON public.quote_requests (status);
CREATE INDEX IF NOT EXISTS idx_quote_requests_assigned ON public.quote_requests (assigned_admin_id);
CREATE INDEX IF NOT EXISTS idx_quote_requests_created ON public.quote_requests (created_at DESC);

CREATE TRIGGER trg_quote_requests_updated_at
  BEFORE UPDATE ON public.quote_requests
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ============================================================================
-- 5. AVAILABILITY SETTINGS & BOOKINGS
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.availability_weekly_rules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  day_of_week SMALLINT NOT NULL UNIQUE CHECK (day_of_week BETWEEN 0 AND 6),
  is_working_day BOOLEAN NOT NULL DEFAULT TRUE,
  start_time TIME NOT NULL DEFAULT '08:00',
  end_time TIME NOT NULL DEFAULT '18:00',
  slot_duration_minutes INTEGER NOT NULL DEFAULT 120 CHECK (slot_duration_minutes >= 30),
  max_bookings_per_slot INTEGER NOT NULL DEFAULT 2 CHECK (max_bookings_per_slot >= 0),
  max_bookings_per_day INTEGER NOT NULL DEFAULT 6 CHECK (max_bookings_per_day >= 0),
  updated_by UUID REFERENCES public.administrators(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TRIGGER trg_availability_weekly_updated_at
  BEFORE UPDATE ON public.availability_weekly_rules
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE IF NOT EXISTS public.availability_date_overrides (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  override_date DATE NOT NULL,
  start_time TIME,
  end_time TIME,
  is_available BOOLEAN NOT NULL DEFAULT FALSE,
  max_bookings INTEGER CHECK (max_bookings IS NULL OR max_bookings >= 0),
  reason TEXT,
  created_by UUID REFERENCES public.administrators(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_availability_overrides_date ON public.availability_date_overrides (override_date);

CREATE TRIGGER trg_availability_overrides_updated_at
  BEFORE UPDATE ON public.availability_date_overrides
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE IF NOT EXISTS public.bookings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  reference_code TEXT NOT NULL UNIQUE,
  customer_id UUID NOT NULL REFERENCES public.customers(id) ON DELETE RESTRICT,
  quote_request_id UUID REFERENCES public.quote_requests(id) ON DELETE SET NULL,
  service_id UUID REFERENCES public.cleaning_services(id) ON DELETE SET NULL,
  service_type TEXT NOT NULL,
  property_type TEXT,
  property_address TEXT,
  postcode TEXT NOT NULL,
  scheduled_date DATE NOT NULL,
  start_time TIME NOT NULL,
  end_time TIME NOT NULL,
  frequency TEXT DEFAULT 'One-Time Cleaning',
  price_gbp NUMERIC(10, 2),
  status TEXT NOT NULL DEFAULT 'new_booking',
  service_job_status TEXT NOT NULL DEFAULT 'new',
  assigned_admin_id UUID REFERENCES public.administrators(id) ON DELETE SET NULL,
  assigned_at TIMESTAMPTZ,
  assigned_by UUID REFERENCES public.administrators(id) ON DELETE SET NULL,
  follow_up_at TIMESTAMPTZ,
  follow_up_note TEXT,
  customer_notes TEXT,
  created_by_admin_id UUID REFERENCES public.administrators(id) ON DELETE SET NULL,
  confirmation_sent_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_bookings_customer ON public.bookings (customer_id);
CREATE INDEX IF NOT EXISTS idx_bookings_date_time ON public.bookings (scheduled_date, start_time);
CREATE INDEX IF NOT EXISTS idx_bookings_status ON public.bookings (status);
CREATE INDEX IF NOT EXISTS idx_bookings_assigned ON public.bookings (assigned_admin_id);

CREATE TRIGGER trg_bookings_updated_at
  BEFORE UPDATE ON public.bookings
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ============================================================================
-- 6. CONVERSATIONS, MESSAGES, & CALL LOGS
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.conversations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id UUID NOT NULL REFERENCES public.customers(id) ON DELETE CASCADE,
  channel TEXT NOT NULL CHECK (channel IN ('email', 'whatsapp', 'website_message', 'quote_thread', 'phone')),
  subject TEXT,
  status TEXT NOT NULL DEFAULT 'unread',
  quote_request_id UUID REFERENCES public.quote_requests(id) ON DELETE SET NULL,
  booking_id UUID REFERENCES public.bookings(id) ON DELETE SET NULL,
  assigned_admin_id UUID REFERENCES public.administrators(id) ON DELETE SET NULL,
  assigned_at TIMESTAMPTZ,
  assigned_by UUID REFERENCES public.administrators(id) ON DELETE SET NULL,
  unread_count INTEGER NOT NULL DEFAULT 0,
  last_message_preview TEXT,
  last_message_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_customer_message_at TIMESTAMPTZ,
  last_admin_reply_at TIMESTAMPTZ,
  follow_up_at TIMESTAMPTZ,
  email_thread_id TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_conversations_customer ON public.conversations (customer_id);
CREATE INDEX IF NOT EXISTS idx_conversations_channel_status ON public.conversations (channel, status);
CREATE INDEX IF NOT EXISTS idx_conversations_last_msg ON public.conversations (last_message_at DESC);
CREATE INDEX IF NOT EXISTS idx_conversations_email_thread ON public.conversations (email_thread_id);

CREATE TRIGGER trg_conversations_updated_at
  BEFORE UPDATE ON public.conversations
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE IF NOT EXISTS public.messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id UUID NOT NULL REFERENCES public.conversations(id) ON DELETE CASCADE,
  customer_id UUID NOT NULL REFERENCES public.customers(id) ON DELETE CASCADE,
  channel TEXT NOT NULL CHECK (channel IN ('email', 'whatsapp', 'website_message')),
  direction TEXT NOT NULL CHECK (direction IN ('inbound', 'outbound')),
  sender_type TEXT NOT NULL CHECK (sender_type IN ('customer', 'admin', 'system')),
  sender_admin_id UUID REFERENCES public.administrators(id) ON DELETE SET NULL,
  source_system TEXT NOT NULL DEFAULT 'admin_dashboard',
  from_address TEXT,
  to_address TEXT,
  subject TEXT,
  body_text TEXT NOT NULL,
  body_html TEXT,
  external_message_id TEXT,
  in_reply_to_id TEXT,
  delivery_status TEXT NOT NULL DEFAULT 'sent',
  error_message TEXT,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  sent_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_messages_channel_external_unique
  ON public.messages (channel, external_message_id)
  WHERE external_message_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_messages_conversation_sent ON public.messages (conversation_id, sent_at ASC);
CREATE INDEX IF NOT EXISTS idx_messages_customer ON public.messages (customer_id);

CREATE TABLE IF NOT EXISTS public.call_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id UUID REFERENCES public.customers(id) ON DELETE SET NULL,
  quote_request_id UUID REFERENCES public.quote_requests(id) ON DELETE SET NULL,
  booking_id UUID REFERENCES public.bookings(id) ON DELETE SET NULL,
  admin_id UUID REFERENCES public.administrators(id) ON DELETE SET NULL,
  direction TEXT NOT NULL CHECK (direction IN ('outbound', 'inbound')),
  from_number TEXT NOT NULL,
  to_number TEXT NOT NULL,
  twilio_call_sid TEXT UNIQUE,
  status TEXT NOT NULL DEFAULT 'initiated',
  duration_seconds INTEGER NOT NULL DEFAULT 0,
  outcome TEXT,
  notes TEXT,
  recording_sid TEXT,
  recording_url TEXT,
  recording_consent_confirmed BOOLEAN NOT NULL DEFAULT FALSE,
  started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  ended_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_call_logs_customer ON public.call_logs (customer_id);
CREATE INDEX IF NOT EXISTS idx_call_logs_started ON public.call_logs (started_at DESC);

CREATE TRIGGER trg_call_logs_updated_at
  BEFORE UPDATE ON public.call_logs
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ============================================================================
-- 7. ESTIMATOR SETTINGS
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.estimator_settings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  config_key TEXT NOT NULL UNIQUE DEFAULT 'default',
  base_hours NUMERIC(6, 2) NOT NULL DEFAULT 2.00,
  bedroom_increment_hours NUMERIC(6, 2) NOT NULL DEFAULT 0.75,
  bathroom_increment_hours NUMERIC(6, 2) NOT NULL DEFAULT 0.50,
  min_hours NUMERIC(6, 2) NOT NULL DEFAULT 2.00,
  min_bedrooms INTEGER NOT NULL DEFAULT 1,
  max_bedrooms INTEGER NOT NULL DEFAULT 5,
  min_bathrooms INTEGER NOT NULL DEFAULT 1,
  max_bathrooms INTEGER NOT NULL DEFAULT 4,
  service_multipliers JSONB NOT NULL,
  frequency_rates JSONB NOT NULL,
  range_lower_offset NUMERIC(8, 2) NOT NULL DEFAULT 5.00,
  range_upper_offset NUMERIC(8, 2) NOT NULL DEFAULT 10.00,
  currency_symbol TEXT NOT NULL DEFAULT '£',
  guide_badge TEXT NOT NULL DEFAULT 'Guide Only',
  subtitle TEXT NOT NULL DEFAULT 'Quick Bristol benchmark calculation',
  disclaimer TEXT NOT NULL DEFAULT 'Official quotes are confirmed after assessing specific property condition, materials, and agreed checklist tasks.',
  updated_by UUID REFERENCES public.administrators(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TRIGGER trg_estimator_settings_updated_at
  BEFORE UPDATE ON public.estimator_settings
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ============================================================================
-- 8. STATUS HISTORY, INTERNAL NOTES, NOTIFICATIONS, AUDIT LOGS, EXPORTS
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.status_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  record_type TEXT NOT NULL CHECK (record_type IN ('quote', 'booking', 'message', 'service')),
  record_id UUID NOT NULL,
  customer_id UUID REFERENCES public.customers(id) ON DELETE SET NULL,
  previous_status TEXT,
  new_status TEXT NOT NULL,
  changed_by_admin_id UUID REFERENCES public.administrators(id) ON DELETE SET NULL,
  changed_by_label TEXT NOT NULL DEFAULT 'System',
  reason_note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_status_history_record ON public.status_history (record_type, record_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.internal_notes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  record_type TEXT NOT NULL CHECK (record_type IN ('customer', 'quote', 'booking', 'conversation')),
  record_id UUID NOT NULL,
  customer_id UUID REFERENCES public.customers(id) ON DELETE CASCADE,
  author_admin_id UUID NOT NULL REFERENCES public.administrators(id) ON DELETE CASCADE,
  note_text TEXT NOT NULL,
  is_follow_up BOOLEAN NOT NULL DEFAULT FALSE,
  follow_up_due_at TIMESTAMPTZ,
  follow_up_completed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_internal_notes_record ON public.internal_notes (record_type, record_id, created_at DESC);

CREATE TRIGGER trg_internal_notes_updated_at
  BEFORE UPDATE ON public.internal_notes
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE IF NOT EXISTS public.notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  recipient_admin_id UUID REFERENCES public.administrators(id) ON DELETE CASCADE,
  type TEXT NOT NULL,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  record_type TEXT,
  record_id UUID,
  customer_id UUID REFERENCES public.customers(id) ON DELETE SET NULL,
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  read_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_notifications_recipient_read ON public.notifications (recipient_admin_id, is_read, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_notifications_created ON public.notifications (created_at DESC);

CREATE TABLE IF NOT EXISTS public.audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  admin_id UUID REFERENCES public.administrators(id) ON DELETE SET NULL,
  actor_email TEXT,
  action TEXT NOT NULL,
  resource_type TEXT NOT NULL,
  resource_id TEXT,
  details JSONB NOT NULL DEFAULT '{}'::jsonb,
  ip_address TEXT,
  user_agent TEXT,
  status TEXT NOT NULL DEFAULT 'success' CHECK (status IN ('success', 'failure', 'denied')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_admin ON public.audit_logs (admin_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_action ON public.audit_logs (action, created_at DESC);

CREATE TABLE IF NOT EXISTS public.export_records (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  admin_id UUID NOT NULL REFERENCES public.administrators(id) ON DELETE CASCADE,
  export_type TEXT NOT NULL,
  format TEXT NOT NULL CHECK (format IN ('csv', 'xlsx', 'pdf')),
  scope TEXT NOT NULL CHECK (scope IN ('individual', 'grouped', 'filtered')),
  filters_applied JSONB NOT NULL DEFAULT '{}'::jsonb,
  record_count INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.sync_state (
  provider TEXT PRIMARY KEY,
  last_uid BIGINT NOT NULL DEFAULT 0,
  last_synced_at TIMESTAMPTZ,
  last_error TEXT,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.integration_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  provider TEXT NOT NULL,
  event_type TEXT NOT NULL,
  external_id TEXT,
  status TEXT NOT NULL CHECK (status IN ('processed', 'ignored', 'failed')),
  payload JSONB,
  error_message TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_integration_events_provider ON public.integration_events (provider, created_at DESC);

-- ============================================================================
-- 9. ATOMIC CONCURRENCY-SAFE BOOKING FUNCTION (prevents double-bookings)
-- ============================================================================
CREATE OR REPLACE FUNCTION public.create_booking_atomic(
  p_reference_code TEXT,
  p_customer_id UUID,
  p_quote_request_id UUID,
  p_service_id UUID,
  p_service_type TEXT,
  p_property_type TEXT,
  p_property_address TEXT,
  p_postcode TEXT,
  p_scheduled_date DATE,
  p_start_time TIME,
  p_end_time TIME,
  p_frequency TEXT,
  p_price_gbp NUMERIC,
  p_status TEXT,
  p_customer_notes TEXT,
  p_created_by_admin_id UUID,
  p_bypass_availability BOOLEAN DEFAULT FALSE
)
RETURNS public.bookings
LANGUAGE plpgsql
AS $$
DECLARE
  v_dow SMALLINT;
  v_rule public.availability_weekly_rules%ROWTYPE;
  v_day_override public.availability_date_overrides%ROWTYPE;
  v_slot_override public.availability_date_overrides%ROWTYPE;
  v_has_day_override BOOLEAN := FALSE;
  v_has_slot_override BOOLEAN := FALSE;
  v_slot_capacity INTEGER;
  v_day_capacity INTEGER;
  v_existing_slot_count INTEGER;
  v_existing_day_count INTEGER;
  v_booking public.bookings%ROWTYPE;
BEGIN
  -- Serialize concurrent bookings on the exact same scheduled_date
  PERFORM pg_advisory_xact_lock(hashtext('ecs_booking_' || p_scheduled_date::TEXT));

  IF NOT p_bypass_availability THEN
    IF p_scheduled_date < CURRENT_DATE THEN
      RAISE EXCEPTION 'BOOKING_UNAVAILABLE: Cannot schedule a booking in the past.';
    END IF;

    v_dow := EXTRACT(DOW FROM p_scheduled_date)::SMALLINT;

    SELECT * INTO v_rule
    FROM public.availability_weekly_rules
    WHERE day_of_week = v_dow;

    -- Check whole-day override
    SELECT * INTO v_day_override
    FROM public.availability_date_overrides
    WHERE override_date = p_scheduled_date
      AND start_time IS NULL
      AND end_time IS NULL
    ORDER BY created_at DESC
    LIMIT 1;
    v_has_day_override := FOUND;

    -- Check slot-specific override
    SELECT * INTO v_slot_override
    FROM public.availability_date_overrides
    WHERE override_date = p_scheduled_date
      AND start_time IS NOT NULL
      AND p_start_time >= start_time
      AND (end_time IS NULL OR p_start_time < end_time)
    ORDER BY created_at DESC
    LIMIT 1;
    v_has_slot_override := FOUND;

    IF v_has_slot_override THEN
      IF NOT v_slot_override.is_available THEN
        RAISE EXCEPTION 'BOOKING_UNAVAILABLE: The selected time slot is blocked.';
      END IF;
    ELSIF v_has_day_override THEN
      IF NOT v_day_override.is_available THEN
        RAISE EXCEPTION 'BOOKING_UNAVAILABLE: The selected date is marked unavailable.';
      END IF;
    ELSE
      IF v_rule.id IS NULL OR NOT v_rule.is_working_day THEN
        RAISE EXCEPTION 'BOOKING_UNAVAILABLE: Exclusive Cleaning Solutions does not operate on this day.';
      END IF;
      IF p_start_time < v_rule.start_time OR p_end_time > v_rule.end_time THEN
        RAISE EXCEPTION 'BOOKING_UNAVAILABLE: Selected time is outside working hours.';
      END IF;
    END IF;

    v_slot_capacity := COALESCE(
      v_slot_override.max_bookings,
      v_day_override.max_bookings,
      v_rule.max_bookings_per_slot,
      1
    );
    v_day_capacity := COALESCE(
      v_day_override.max_bookings,
      v_rule.max_bookings_per_day,
      6
    );

    SELECT COUNT(*) INTO v_existing_slot_count
    FROM public.bookings
    WHERE scheduled_date = p_scheduled_date
      AND start_time = p_start_time
      AND status NOT IN ('cancelled', 'no_show');

    IF v_existing_slot_count >= v_slot_capacity THEN
      RAISE EXCEPTION 'BOOKING_SLOT_FULL: This time slot has reached its maximum booking capacity.';
    END IF;

    SELECT COUNT(*) INTO v_existing_day_count
    FROM public.bookings
    WHERE scheduled_date = p_scheduled_date
      AND status NOT IN ('cancelled', 'no_show');

    IF v_existing_day_count >= v_day_capacity THEN
      RAISE EXCEPTION 'BOOKING_DAY_FULL: This date has reached its maximum daily booking capacity.';
    END IF;
  END IF;

  INSERT INTO public.bookings (
    reference_code, customer_id, quote_request_id, service_id, service_type,
    property_type, property_address, postcode, scheduled_date, start_time, end_time,
    frequency, price_gbp, status, customer_notes, created_by_admin_id
  ) VALUES (
    p_reference_code, p_customer_id, p_quote_request_id, p_service_id, p_service_type,
    p_property_type, p_property_address, p_postcode, p_scheduled_date, p_start_time, p_end_time,
    COALESCE(p_frequency, 'One-Time Cleaning'), p_price_gbp, COALESCE(p_status, 'new_booking'),
    p_customer_notes, p_created_by_admin_id
  )
  RETURNING * INTO v_booking;

  RETURN v_booking;
END;
$$;

-- ============================================================================
-- 10. ENABLE ROW LEVEL SECURITY (backend uses service_role / direct postgres)
-- ============================================================================
ALTER TABLE public.administrators ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.administrator_permissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_password_otps ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cleaning_services ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.request_statuses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.quote_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.availability_weekly_rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.availability_date_overrides ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bookings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.call_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.estimator_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.status_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.internal_notes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.export_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sync_state ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.integration_events ENABLE ROW LEVEL SECURITY;
