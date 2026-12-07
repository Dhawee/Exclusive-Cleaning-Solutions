import { PoolClient } from "pg";
import { query } from "../config/database";
import { normalizeEmail, normalizePhone } from "../utils/references";

export interface UpsertCustomerInput {
  fullName: string;
  email?: string | null;
  phone?: string | null;
  whatsappNumber?: string | null;
  postcode?: string | null;
  addressLine?: string | null;
  propertyType?: string | null;
  propertySize?: string | null;
  privacyConsent?: boolean;
  marketingConsent?: boolean;
  whatsappOptIn?: boolean;
  source?: string;
  createdByAdminId?: string | null;
}

export async function upsertCustomer(
  input: UpsertCustomerInput,
  client?: PoolClient
): Promise<{ id: string; full_name: string; email: string | null; phone: string | null; whatsapp_number: string | null }> {
  const exec = client ? client.query.bind(client) : query;
  const email = input.email ? normalizeEmail(input.email) : null;
  const phone = input.phone ? normalizePhone(input.phone) : null;
  const whatsappNumber = input.whatsappNumber ? normalizePhone(input.whatsappNumber) : null;

  // 1. Try matching by email first, then phone/whatsapp
  let existingId: string | null = null;

  if (email) {
    const byEmail = await exec<{ id: string }>(
      `SELECT id FROM public.customers WHERE LOWER(email) = $1 LIMIT 1`,
      [email]
    );
    if (byEmail.rows[0]) existingId = byEmail.rows[0].id;
  }

  if (!existingId && (phone || whatsappNumber)) {
    const lookupPhone = whatsappNumber || phone;
    const byPhone = await exec<{ id: string }>(
      `SELECT id FROM public.customers WHERE phone = $1 OR whatsapp_number = $1 LIMIT 1`,
      [lookupPhone]
    );
    if (byPhone.rows[0]) existingId = byPhone.rows[0].id;
  }

  if (existingId) {
    const updated = await exec<{
      id: string;
      full_name: string;
      email: string | null;
      phone: string | null;
      whatsapp_number: string | null;
    }>(
      `UPDATE public.customers
       SET
         full_name = COALESCE(NULLIF($2, ''), full_name),
         email = COALESCE(email, $3),
         phone = COALESCE(NULLIF($4, ''), phone),
         whatsapp_number = COALESCE(NULLIF($5, ''), whatsapp_number),
         postcode = COALESCE(NULLIF($6, ''), postcode),
         address_line = COALESCE(NULLIF($7, ''), address_line),
         property_type = COALESCE(NULLIF($8, ''), property_type),
         property_size = COALESCE(NULLIF($9, ''), property_size),
         marketing_consent = CASE WHEN $10::boolean IS TRUE THEN TRUE ELSE marketing_consent END,
         whatsapp_opt_in = CASE WHEN $11::boolean IS TRUE THEN TRUE ELSE whatsapp_opt_in END,
         whatsapp_opt_in_at = CASE WHEN $11::boolean IS TRUE AND whatsapp_opt_in_at IS NULL THEN NOW() ELSE whatsapp_opt_in_at END
       WHERE id = $1
       RETURNING id, full_name, email, phone, whatsapp_number`,
      [
        existingId,
        input.fullName,
        email,
        phone,
        whatsappNumber,
        input.postcode || null,
        input.addressLine || null,
        input.propertyType || null,
        input.propertySize || null,
        Boolean(input.marketingConsent),
        Boolean(input.whatsappOptIn),
      ]
    );
    return updated.rows[0];
  }

  const inserted = await exec<{
    id: string;
    full_name: string;
    email: string | null;
    phone: string | null;
    whatsapp_number: string | null;
  }>(
    `INSERT INTO public.customers (
      full_name, email, phone, whatsapp_number, postcode, address_line,
      property_type, property_size, privacy_consent, marketing_consent,
      whatsapp_opt_in, whatsapp_opt_in_at, source, created_by
    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
    RETURNING id, full_name, email, phone, whatsapp_number`,
    [
      input.fullName,
      email,
      phone,
      whatsappNumber || phone,
      input.postcode || null,
      input.addressLine || null,
      input.propertyType || null,
      input.propertySize || null,
      input.privacyConsent ?? true,
      Boolean(input.marketingConsent),
      Boolean(input.whatsappOptIn),
      input.whatsappOptIn ? new Date() : null,
      input.source || "website",
      input.createdByAdminId || null,
    ]
  );

  return inserted.rows[0];
}
