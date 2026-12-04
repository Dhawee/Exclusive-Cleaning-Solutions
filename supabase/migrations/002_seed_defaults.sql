-- Exclusive Cleaning Solutions — Seed Data
-- Migration 002: Services, Estimator Defaults, Weekly Availability, Request Statuses

-- 1. Cleaning Services (matches src/lib/services-data.ts)
INSERT INTO public.cleaning_services (slug, title, category, short_description, pricing_note, base_duration_minutes, sort_order)
VALUES
  ('residential-cleaning', 'Residential Cleaning', 'domestic', 'Keep your home fresh, tidy, and welcoming with professional cleaning tailored to your household''s needs.', 'Bespoke quotes based on number of rooms, property layout, and cleaning frequency.', 120, 1),
  ('commercial-cleaning', 'Commercial Cleaning', 'commercial', 'Maintain clean, presentable working environments that create a positive impression on employees, visitors, and customers.', 'Custom contract rates tailored to floor area, footfall, and visit schedule.', 180, 2),
  ('deep-cleaning', 'Deep Cleaning', 'specialist', 'Give your space extra attention with detailed cleaning designed to tackle accumulated dirt, grime, and overlooked areas.', 'Priced per property square meterage and baseline condition assessment.', 240, 3),
  ('end-of-tenancy-cleaning', 'End-of-Tenancy / Moving Cleaning', 'specialist', 'Prepare properties for new occupants with detailed cleaning designed to leave spaces fresh and presentable.', 'Fixed-scope quotes based on property bedroom/bathroom count.', 240, 4),
  ('airbnb-rental-cleaning', 'Airbnb / Short-Term Rental Cleaning', 'commercial', 'Keep your rental accommodation welcoming and presentable between guest stays with professional cleaning support.', 'Predictable per-turnaround pricing tailored to unit size and laundry requirements.', 120, 5),
  ('ironing-services', 'Ironing Services', 'domestic', 'Enjoy additional convenience with ironing services available upon request.', 'Available on an hourly basis or per-basket arrangement upon request.', 90, 6),
  ('carpet-cleaning', 'Carpet Cleaning', 'specialist', 'Improve the appearance and freshness of your carpets with suitable cleaning methods tailored to the material and condition.', 'Priced by number of rooms, hallway runners, or square metres.', 120, 7),
  ('oven-cleaning', 'Oven Cleaning', 'specialist', 'Remove built-up grease and food residue from suitable oven surfaces with careful, detailed cleaning.', 'Single, double, range, or AGA oven options with fixed quotes.', 90, 8)
ON CONFLICT (slug) DO NOTHING;

-- 2. Ballpark Estimator Default Settings (matches src/components/quote/QuoteEstimator.tsx)
INSERT INTO public.estimator_settings (
  config_key,
  base_hours,
  bedroom_increment_hours,
  bathroom_increment_hours,
  min_hours,
  min_bedrooms,
  max_bedrooms,
  min_bathrooms,
  max_bathrooms,
  service_multipliers,
  frequency_rates,
  range_lower_offset,
  range_upper_offset,
  currency_symbol,
  guide_badge,
  subtitle,
  disclaimer
)
VALUES (
  'default',
  2.00,
  0.75,
  0.50,
  2.00,
  1,
  5,
  1,
  4,
  '[
    {"key": "residential", "label": "Regular", "multiplier": 1.0, "active": true},
    {"key": "deep", "label": "Deep Clean", "multiplier": 1.6, "active": true},
    {"key": "end-of-tenancy", "label": "End of Tenancy", "multiplier": 1.8, "active": true}
  ]'::jsonb,
  '[
    {"key": "weekly", "label": "Weekly", "hourlyRate": 18.5, "active": true},
    {"key": "fortnightly", "label": "Fortnightly", "hourlyRate": 19.5, "active": true},
    {"key": "one-off", "label": "One-Off", "hourlyRate": 22.0, "active": true}
  ]'::jsonb,
  5.00,
  10.00,
  '£',
  'Guide Only',
  'Quick Bristol benchmark calculation',
  'Official quotes are confirmed after assessing specific property condition, materials, and agreed checklist tasks.'
)
ON CONFLICT (config_key) DO NOTHING;

-- 3. Default Weekly Availability (0=Sunday .. 6=Saturday)
INSERT INTO public.availability_weekly_rules (day_of_week, is_working_day, start_time, end_time, slot_duration_minutes, max_bookings_per_slot, max_bookings_per_day)
VALUES
  (0, FALSE, '09:00', '17:00', 120, 0, 0),   -- Sunday: Closed
  (1, TRUE,  '08:00', '18:00', 120, 2, 6),   -- Monday
  (2, TRUE,  '08:00', '18:00', 120, 2, 6),   -- Tuesday
  (3, TRUE,  '08:00', '18:00', 120, 2, 6),   -- Wednesday
  (4, TRUE,  '08:00', '18:00', 120, 2, 6),   -- Thursday
  (5, TRUE,  '08:00', '18:00', 120, 2, 6),   -- Friday
  (6, TRUE,  '09:00', '17:00', 120, 2, 4)    -- Saturday
ON CONFLICT (day_of_week) DO NOTHING;

-- 4. Default System Request Statuses
INSERT INTO public.request_statuses (record_type, code, label, color_hex, badge_bg, badge_text, is_system, is_active, is_default, sort_order)
VALUES
  -- A. Free Quote Requests
  ('quote', 'new', 'New', '#2563EB', '#EFF6FF', '#1D4ED8', TRUE, TRUE, TRUE, 1),
  ('quote', 'pending', 'Pending', '#D97706', '#FFFBEB', '#B45309', TRUE, TRUE, FALSE, 2),
  ('quote', 'reviewed', 'Reviewed', '#0284C7', '#F0F9FF', '#0369A1', TRUE, TRUE, FALSE, 3),
  ('quote', 'in_progress', 'In Progress', '#7C3AED', '#F5F3FF', '#6D28D9', TRUE, TRUE, FALSE, 4),
  ('quote', 'awaiting_customer', 'Awaiting Customer Response', '#EA580C', '#FFF7ED', '#C2410C', TRUE, TRUE, FALSE, 5),
  ('quote', 'quoted', 'Quoted', '#0891B2', '#ECFEFF', '#0E7490', TRUE, TRUE, FALSE, 6),
  ('quote', 'approved', 'Approved', '#059669', '#ECFDF5', '#047857', TRUE, TRUE, FALSE, 7),
  ('quote', 'rejected', 'Rejected', '#DC2626', '#FEF2F2', '#B91C1C', TRUE, TRUE, FALSE, 8),
  ('quote', 'completed', 'Completed', '#16A34A', '#F0FDF4', '#15803D', TRUE, TRUE, FALSE, 9),
  ('quote', 'cancelled', 'Cancelled', '#64748B', '#F8FAFC', '#475569', TRUE, TRUE, FALSE, 10),
  ('quote', 'on_hold', 'On Hold', '#71717A', '#F4F4F5', '#3F3F46', FALSE, TRUE, FALSE, 11),

  -- B. Cleaning Bookings & Appointments
  ('booking', 'new_booking', 'New Booking', '#2563EB', '#EFF6FF', '#1D4ED8', TRUE, TRUE, TRUE, 1),
  ('booking', 'pending_confirmation', 'Pending Confirmation', '#D97706', '#FFFBEB', '#B45309', TRUE, TRUE, FALSE, 2),
  ('booking', 'confirmed', 'Confirmed', '#059669', '#ECFDF5', '#047857', TRUE, TRUE, FALSE, 3),
  ('booking', 'scheduled', 'Scheduled', '#0891B2', '#ECFEFF', '#0E7490', TRUE, TRUE, FALSE, 4),
  ('booking', 'in_progress', 'In Progress', '#7C3AED', '#F5F3FF', '#6D28D9', TRUE, TRUE, FALSE, 5),
  ('booking', 'completed', 'Completed', '#16A34A', '#F0FDF4', '#15803D', TRUE, TRUE, FALSE, 6),
  ('booking', 'rescheduled', 'Rescheduled', '#EA580C', '#FFF7ED', '#C2410C', TRUE, TRUE, FALSE, 7),
  ('booking', 'cancelled', 'Cancelled', '#64748B', '#F8FAFC', '#475569', TRUE, TRUE, FALSE, 8),
  ('booking', 'no_show', 'No Show', '#DC2626', '#FEF2F2', '#B91C1C', TRUE, TRUE, FALSE, 9),
  ('booking', 'awaiting_payment', 'Awaiting Payment', '#CA8A04', '#FEFCE8', '#A16207', FALSE, TRUE, FALSE, 10),

  -- C. Direct Customer Messages & Conversations
  ('message', 'unread', 'Unread', '#2563EB', '#EFF6FF', '#1D4ED8', TRUE, TRUE, TRUE, 1),
  ('message', 'read', 'Read', '#0284C7', '#F0F9FF', '#0369A1', TRUE, TRUE, FALSE, 2),
  ('message', 'pending_response', 'Pending Response', '#D97706', '#FFFBEB', '#B45309', TRUE, TRUE, FALSE, 3),
  ('message', 'replied', 'Replied', '#059669', '#ECFDF5', '#047857', TRUE, TRUE, FALSE, 4),
  ('message', 'awaiting_customer', 'Awaiting Customer Response', '#EA580C', '#FFF7ED', '#C2410C', TRUE, TRUE, FALSE, 5),
  ('message', 'resolved', 'Resolved', '#16A34A', '#F0FDF4', '#15803D', TRUE, TRUE, FALSE, 6),
  ('message', 'closed', 'Closed', '#64748B', '#F8FAFC', '#475569', TRUE, TRUE, FALSE, 7),

  -- D. Service Requests and Jobs
  ('service', 'new', 'New', '#2563EB', '#EFF6FF', '#1D4ED8', TRUE, TRUE, TRUE, 1),
  ('service', 'pending', 'Pending', '#D97706', '#FFFBEB', '#B45309', TRUE, TRUE, FALSE, 2),
  ('service', 'assigned', 'Assigned', '#0891B2', '#ECFEFF', '#0E7490', TRUE, TRUE, FALSE, 3),
  ('service', 'in_progress', 'In Progress', '#7C3AED', '#F5F3FF', '#6D28D9', TRUE, TRUE, FALSE, 4),
  ('service', 'on_hold', 'On Hold', '#71717A', '#F4F4F5', '#3F3F46', TRUE, TRUE, FALSE, 5),
  ('service', 'completed', 'Completed', '#16A34A', '#F0FDF4', '#15803D', TRUE, TRUE, FALSE, 6),
  ('service', 'cancelled', 'Cancelled', '#64748B', '#F8FAFC', '#475569', TRUE, TRUE, FALSE, 7)
ON CONFLICT (record_type, code) DO NOTHING;

-- 5. Sync State Initialization
INSERT INTO public.sync_state (provider, last_uid)
VALUES
  ('zoho_imap_inbox', 0),
  ('zoho_imap_sent', 0)
ON CONFLICT (provider) DO NOTHING;
