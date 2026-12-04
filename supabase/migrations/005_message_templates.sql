-- Exclusive Cleaning Solutions — Migration 005
-- Categorized Message Templates for Admin Communications

CREATE TABLE IF NOT EXISTS public.message_templates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  category TEXT NOT NULL,
  name TEXT NOT NULL,
  subject_template TEXT,
  body_template TEXT NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order INTEGER NOT NULL DEFAULT 10,
  created_by UUID REFERENCES public.administrators(id) ON DELETE SET NULL,
  updated_by UUID REFERENCES public.administrators(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_message_templates_active
  ON public.message_templates(is_active, category, sort_order);

INSERT INTO public.message_templates (category, name, subject_template, body_template, sort_order)
SELECT v.category, v.name, v.subject_template, v.body_template, v.sort_order
FROM (
  VALUES
    (
      'quote_acknowledgement',
      'Quote Enquiry Acknowledgement',
      '[{reference}] Your Cleaning Quote Enquiry — Exclusive Cleaning Solutions',
      E'Hello {customer_name},\n\nThank you for contacting Exclusive Cleaning Solutions regarding your {service_type} enquiry ({reference}).\n\nWe have received your property details and our team is reviewing your requirements. We will follow up with a tailored estimate or any clarifying questions shortly.\n\nKind regards,\n{admin_name}\nExclusive Cleaning Solutions\nTel: +44 7848 116898',
      1
    ),
    (
      'quote_follow_up',
      'Quote Sent & Price Breakdown',
      'Re: [{reference}] Your Cleaning Quote — Exclusive Cleaning Solutions',
      E'Hello {customer_name},\n\nThank you for your patience. Following our review of your {service_type} enquiry ({reference}), please find our quote details below:\n\n- Estimated Price: {quoted_amount}\n- Preferred Schedule: {preferred_date}\n\nPlease reply to this message if you would like to confirm a booking slot or adjust any requirements.\n\nKind regards,\n{admin_name}\nExclusive Cleaning Solutions\nTel: +44 7848 116898',
      2
    ),
    (
      'booking_confirmation',
      'Booking Confirmation Request',
      '[{reference}] Please Confirm Your Cleaning Appointment — Exclusive Cleaning Solutions',
      E'Hello {customer_name},\n\nWe have provisionally scheduled your {service_type} appointment ({reference}) for {preferred_date}.\n\nPlease reply to confirm that this date and time slot works for you, along with any parking or property access instructions.\n\nKind regards,\n{admin_name}\nExclusive Cleaning Solutions\nTel: +44 7848 116898',
      3
    ),
    (
      'booking_update',
      'Booking Schedule Update',
      '[{reference}] Update to Your Cleaning Appointment — Exclusive Cleaning Solutions',
      E'Hello {customer_name},\n\nWe are writing to share an update regarding your cleaning booking ({reference}).\n\nPlease let us know if you have any questions or would like to make any adjustments to the schedule.\n\nKind regards,\n{admin_name}\nExclusive Cleaning Solutions\nTel: +44 7848 116898',
      4
    ),
    (
      'follow_up',
      'Customer Follow-Up Check-In',
      'Following up on your enquiry [{reference}] — Exclusive Cleaning Solutions',
      E'Hello {customer_name},\n\nWe wanted to follow up on your recent enquiry ({reference}) with Exclusive Cleaning Solutions to see if you still require assistance or would like to arrange a convenient date.\n\nPlease feel free to reply whenever it suits you.\n\nKind regards,\n{admin_name}\nExclusive Cleaning Solutions\nTel: +44 7848 116898',
      5
    ),
    (
      'payment_reminder',
      'Payment Reminder',
      '[{reference}] Friendly Payment Reminder — Exclusive Cleaning Solutions',
      E'Hello {customer_name},\n\nThis is a polite reminder regarding the outstanding balance for your {service_type} service ({reference}).\n\nIf you have already made payment, please disregard this message. Otherwise, please reply if you need another copy of the payment details.\n\nKind regards,\n{admin_name}\nExclusive Cleaning Solutions\nTel: +44 7848 116898',
      6
    ),
    (
      'general_response',
      'General Customer Response',
      'Exclusive Cleaning Solutions — Response to Your Message',
      E'Hello {customer_name},\n\nThank you for getting in touch with Exclusive Cleaning Solutions.\n\n\n\nKind regards,\n{admin_name}\nExclusive Cleaning Solutions\nTel: +44 7848 116898',
      7
    )
) AS v(category, name, subject_template, body_template, sort_order)
WHERE NOT EXISTS (
  SELECT 1 FROM public.message_templates mt WHERE mt.category = v.category AND mt.name = v.name
);
