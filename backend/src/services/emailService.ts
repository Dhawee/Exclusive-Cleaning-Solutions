import crypto from "crypto";
import { Resend } from "resend";
import { env } from "../config/env";
import { query } from "../config/database";

let resendClient: Resend | null = null;

export function isResendConfigured(): boolean {
  return Boolean(env.RESEND_API_KEY && env.RESEND_API_KEY.trim());
}

function getResend(): Resend | null {
  if (!isResendConfigured()) return null;
  if (!resendClient) {
    resendClient = new Resend(env.RESEND_API_KEY);
  }
  return resendClient;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function wrapEmailLayout(title: string, bodyHtml: string): string {
  return `
  <!DOCTYPE html>
  <html lang="en">
  <head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
  <body style="margin:0;padding:0;background:#F5F7FA;font-family:Segoe UI,Roboto,Helvetica,Arial,sans-serif;color:#171717;">
    <table width="100%" cellpadding="0" cellspacing="0" style="padding:28px 16px;">
      <tr><td align="center">
        <table width="600" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%;background:#FFFFFF;border-radius:16px;overflow:hidden;border:1px solid #E5E9F0;">
          <tr>
            <td style="background:#102B4E;padding:24px 28px;color:#FFFFFF;">
              <div style="font-size:11px;letter-spacing:1.5px;text-transform:uppercase;color:#28ABE3;font-weight:700;">Exclusive Cleaning Solutions</div>
              <h1 style="margin:6px 0 0;font-size:20px;font-weight:700;color:#FFFFFF;">${escapeHtml(title)}</h1>
            </td>
          </tr>
          <tr>
            <td style="padding:28px;font-size:14px;line-height:1.65;color:#334155;">
              ${bodyHtml}
            </td>
          </tr>
          <tr>
            <td style="background:#F8FAFC;padding:18px 28px;border-top:1px solid #E5E9F0;font-size:12px;color:#64748B;">
              <strong>Exclusive Cleaning Solutions</strong> • 195 Long Down Avenue, Bristol, BS16 1GE<br>
              Phone: +44 7848 116898 • Email: ${escapeHtml(env.BUSINESS_EMAIL)}
            </td>
          </tr>
        </table>
      </td></tr>
    </table>
  </body>
  </html>`;
}

export interface SendEmailOptions {
  to: string | string[];
  subject: string;
  text: string;
  html?: string;
  replyTo?: string;
  inReplyTo?: string | null;
  references?: string[];
  customMessageId?: string;
  idempotencyKey?: string;
}

export interface SendEmailResult {
  sent: boolean;
  deliveryMode: "resend" | "local";
  providerId: string | null;
  rfcMessageId: string;
  error?: string;
}

export async function sendTransactionalEmail(options: SendEmailOptions): Promise<SendEmailResult> {
  const rfcMessageId =
    options.customMessageId ||
    `<ecs-${crypto.randomUUID()}@exclusivecleaningsolutions.co.uk>`;

  const resend = getResend();
  if (!resend) {
    await query(
      `INSERT INTO public.integration_events (provider, event_type, external_id, status, payload)
       VALUES ('local_outbox', 'send_email', $1, 'sent_local', $2::jsonb)`,
      [
        rfcMessageId,
        JSON.stringify({
          to: options.to,
          subject: options.subject,
          preview: options.text.slice(0, 240),
        }),
      ]
    ).catch(() => {});

    return {
      sent: true,
      deliveryMode: "local",
      providerId: `local-${crypto.randomUUID().slice(0, 8)}`,
      rfcMessageId,
    };
  }

  try {
    const headers: Record<string, string> = {
      "Message-ID": rfcMessageId,
    };
    if (options.inReplyTo) {
      headers["In-Reply-To"] = options.inReplyTo;
    }
    if (options.references && options.references.length > 0) {
      headers["References"] = options.references.join(" ");
    }

    const result = await resend.emails.send(
      {
        from: env.RESEND_FROM_EMAIL,
        to: Array.isArray(options.to) ? options.to : [options.to],
        subject: options.subject,
        text: options.text,
        html: options.html || wrapEmailLayout(options.subject, `<p>${escapeHtml(options.text).replace(/\n/g, "<br>")}</p>`),
        replyTo: options.replyTo || env.RESEND_REPLY_TO_EMAIL,
        headers,
      },
      options.idempotencyKey ? { idempotencyKey: options.idempotencyKey } : undefined
    );

    if (result.error) {
      await query(
        `INSERT INTO public.integration_events (provider, event_type, external_id, status, payload, error_message)
         VALUES ('resend', 'send_email', $1, 'failed', $2::jsonb, $3)`,
        [rfcMessageId, JSON.stringify({ to: options.to, subject: options.subject }), result.error.message]
      ).catch(() => {});
      return {
        sent: false,
        deliveryMode: "resend",
        providerId: null,
        rfcMessageId,
        error: result.error.message,
      };
    }

    return {
      sent: true,
      deliveryMode: "resend",
      providerId: result.data?.id || null,
      rfcMessageId,
    };
  } catch (error) {
    const msg = error instanceof Error ? error.message : "Failed to send email via email provider";
    return {
      sent: false,
      deliveryMode: "resend",
      providerId: null,
      rfcMessageId,
      error: msg,
    };
  }
}

export async function sendAdminOtpEmail(params: {
  email: string;
  fullName: string;
  otp: string;
  expiryMinutes: number;
}): Promise<SendEmailResult> {
  const html = wrapEmailLayout(
    "Administrator Password Reset OTP",
    `
      <p>Hello ${escapeHtml(params.fullName)},</p>
      <p>We received a request to reset your Exclusive Cleaning Solutions administrator password.</p>
      <div style="margin:22px 0;padding:18px;background:#EAF1F8;border:1px solid #28ABE3;border-radius:12px;text-align:center;">
        <div style="font-size:11px;text-transform:uppercase;letter-spacing:1.2px;color:#102B4E;font-weight:700;">One-Time Verification Code</div>
        <div style="font-size:32px;letter-spacing:8px;font-weight:800;color:#102B4E;margin-top:6px;">${escapeHtml(params.otp)}</div>
      </div>
      <p>This code expires in <strong>${params.expiryMinutes} minutes</strong> and can only be used once.</p>
      <p style="color:#64748B;font-size:12px;">If you did not request a password reset, you can safely ignore this email.</p>
    `
  );

  return sendTransactionalEmail({
    to: params.email,
    subject: "Exclusive Cleaning Solutions — Password Reset OTP",
    text: `Hello ${params.fullName},\n\nYour password reset OTP is: ${params.otp}\nIt expires in ${params.expiryMinutes} minutes and can only be used once.\n\nIf you did not request this, please ignore this email.`,
    html,
  });
}

export async function sendPasswordChangedAlert(params: {
  email: string;
  fullName: string;
}): Promise<SendEmailResult> {
  const html = wrapEmailLayout(
    "Your Administrator Password Was Changed",
    `
      <p>Hello ${escapeHtml(params.fullName)},</p>
      <p>This is a security confirmation that your Exclusive Cleaning Solutions administrator password was successfully reset on ${new Date().toUTCString()}.</p>
      <p>If you did not make this change, contact the Main Administrator immediately.</p>
    `
  );

  return sendTransactionalEmail({
    to: params.email,
    subject: "Security Notice: Administrator Password Changed",
    text: `Hello ${params.fullName}, your administrator password was successfully changed on ${new Date().toUTCString()}.`,
    html,
  });
}

export async function sendAdminInvitationEmail(params: {
  email: string;
  fullName: string;
  roleName: string;
  activationUrl: string;
}): Promise<SendEmailResult> {
  const html = wrapEmailLayout(
    "You Have Been Invited as an Administrator",
    `
      <p>Hello ${escapeHtml(params.fullName)},</p>
      <p>You have been invited to join the <strong>Exclusive Cleaning Solutions</strong> Admin Dashboard with the role <strong>${escapeHtml(params.roleName)}</strong>.</p>
      <p>Click the button below to set your password and activate your account (link expires in 48 hours):</p>
      <p style="margin:24px 0;">
        <a href="${escapeHtml(params.activationUrl)}" style="display:inline-block;padding:12px 24px;background:#102B4E;color:#FFFFFF;text-decoration:none;border-radius:10px;font-weight:700;">
          Activate Administrator Account
        </a>
      </p>
      <p style="font-size:12px;color:#64748B;word-break:break-all;">Or copy this link: ${escapeHtml(params.activationUrl)}</p>
    `
  );

  return sendTransactionalEmail({
    to: params.email,
    subject: "Activate Your Exclusive Cleaning Solutions Admin Account",
    text: `Hello ${params.fullName},\n\nYou have been invited as ${params.roleName}.\nActivate your account here: ${params.activationUrl}\n\nThis link expires in 48 hours.`,
    html,
  });
}

export async function sendNewQuoteAdminAlert(params: {
  referenceCode: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  serviceType: string;
  postcode: string;
  preferredDate?: string | null;
  frequency?: string | null;
  propertySize?: string | null;
  additionalDetails?: string | null;
  customMessageId?: string;
  idempotencyKey?: string;
}): Promise<SendEmailResult> {
  const html = wrapEmailLayout(
    `New Quote Request [${params.referenceCode}]`,
    `
      <p>A new free quote request has been submitted and saved in Supabase.</p>
      <table width="100%" cellpadding="6" cellspacing="0" style="background:#F8FAFC;border-radius:10px;border:1px solid #E5E9F0;font-size:13px;">
        <tr><td><strong>Reference:</strong></td><td>${escapeHtml(params.referenceCode)}</td></tr>
        <tr><td><strong>Customer:</strong></td><td>${escapeHtml(params.customerName)}</td></tr>
        <tr><td><strong>Email:</strong></td><td>${escapeHtml(params.customerEmail)}</td></tr>
        <tr><td><strong>Phone:</strong></td><td>${escapeHtml(params.customerPhone)}</td></tr>
        <tr><td><strong>Service:</strong></td><td>${escapeHtml(params.serviceType)}</td></tr>
        <tr><td><strong>Postcode:</strong></td><td>${escapeHtml(params.postcode)}</td></tr>
        <tr><td><strong>Preferred Date:</strong></td><td>${escapeHtml(params.preferredDate || "Not specified")}</td></tr>
        <tr><td><strong>Frequency:</strong></td><td>${escapeHtml(params.frequency || "Not specified")}</td></tr>
        <tr><td><strong>Property Size:</strong></td><td>${escapeHtml(params.propertySize || "Not specified")}</td></tr>
      </table>
      ${params.additionalDetails ? `<p style="margin-top:16px;"><strong>Details:</strong><br>${escapeHtml(params.additionalDetails).replace(/\n/g, "<br>")}</p>` : ""}
      <p style="margin-top:16px;font-size:12px;color:#64748B;">Tip: Replying to this email from your business email app replies directly to ${escapeHtml(params.customerEmail)} and automatically syncs with the Admin Dashboard.</p>
    `
  );

  return sendTransactionalEmail({
    to: env.BUSINESS_EMAIL,
    replyTo: params.customerEmail,
    customMessageId: params.customMessageId,
    idempotencyKey: params.idempotencyKey,
    subject: `[${params.referenceCode}] New Quote Request — ${params.customerName}`,
    text: `New Quote Request [${params.referenceCode}]\nCustomer: ${params.customerName} (${params.customerEmail}, ${params.customerPhone})\nService: ${params.serviceType}\nPostcode: ${params.postcode}\nPreferred Date: ${params.preferredDate || "N/A"}\nDetails: ${params.additionalDetails || "None"}`,
    html,
  });
}

export async function sendCustomerQuoteConfirmationEmail(params: {
  toCustomerEmail: string;
  customerName: string;
  referenceCode: string;
  serviceType: string;
  postcode: string;
  preferredDate?: string | null;
  customMessageId?: string;
  idempotencyKey?: string;
}): Promise<SendEmailResult> {
  const html = wrapEmailLayout(
    `Quote Enquiry Received [${params.referenceCode}]`,
    `
      <p>Hello ${escapeHtml(params.customerName)},</p>
      <p>Thank you for contacting <strong>Exclusive Cleaning Solutions</strong>. We have received your quote enquiry and assigned it the reference number below for your records:</p>
      <div style="margin:18px 0;padding:14px 18px;background:#EAF1F8;border:1px solid #28ABE3;border-radius:10px;">
        <div style="font-size:11px;text-transform:uppercase;color:#102B4E;font-weight:700;">Your Request Reference</div>
        <div style="font-size:20px;font-weight:800;color:#102B4E;font-family:monospace;margin-top:4px;">${escapeHtml(params.referenceCode)}</div>
      </div>
      <table width="100%" cellpadding="6" cellspacing="0" style="background:#F8FAFC;border-radius:10px;border:1px solid #E5E9F0;font-size:13px;">
        <tr><td><strong>Service:</strong></td><td>${escapeHtml(params.serviceType)}</td></tr>
        <tr><td><strong>Postcode:</strong></td><td>${escapeHtml(params.postcode)}</td></tr>
        <tr><td><strong>Preferred Date:</strong></td><td>${escapeHtml(params.preferredDate || "Flexible / Not specified")}</td></tr>
      </table>
      <p style="margin-top:16px;">Our Bristol team will review your requirements and get back to you shortly. Simply reply to this email if you would like to add any extra details.</p>
    `
  );

  return sendTransactionalEmail({
    to: params.toCustomerEmail,
    subject: `[${params.referenceCode}] We Have Received Your Quote Enquiry — Exclusive Cleaning Solutions`,
    text: `Hello ${params.customerName},\n\nThank you for contacting Exclusive Cleaning Solutions.\nYour Request Reference: ${params.referenceCode}\nService: ${params.serviceType}\nPostcode: ${params.postcode}\nPreferred Date: ${params.preferredDate || "Not specified"}\n\nOur Bristol team will review your enquiry and respond shortly.`,
    html,
    customMessageId: params.customMessageId,
    idempotencyKey: params.idempotencyKey,
  });
}

export async function sendNewContactAdminAlert(params: {
  referenceCode?: string;
  customerName: string;
  customerEmail: string;
  customerPhone?: string | null;
  subject: string;
  message: string;
  conversationId: string;
  customMessageId?: string;
}): Promise<SendEmailResult> {
  const tag = params.referenceCode || `MSG-${params.conversationId.slice(0, 8).toUpperCase()}`;
  const html = wrapEmailLayout(
    `New Website Message [${tag}]`,
    `
      <p>A customer submitted a direct message through the website contact form.</p>
      <p><strong>Reference:</strong> ${escapeHtml(tag)}<br>
      <strong>From:</strong> ${escapeHtml(params.customerName)} (${escapeHtml(params.customerEmail)}${params.customerPhone ? `, ${escapeHtml(params.customerPhone)}` : ""})<br>
      <strong>Subject:</strong> ${escapeHtml(params.subject)}</p>
      <div style="background:#F8FAFC;padding:16px;border-radius:10px;border:1px solid #E5E9F0;">
        ${escapeHtml(params.message).replace(/\n/g, "<br>")}
      </div>
      <p style="margin-top:16px;font-size:12px;color:#64748B;">Replying directly to this email replies to ${escapeHtml(params.customerEmail)} and syncs to [${escapeHtml(tag)}] in the Admin Dashboard.</p>
    `
  );

  return sendTransactionalEmail({
    to: env.BUSINESS_EMAIL,
    replyTo: params.customerEmail,
    customMessageId: params.customMessageId,
    subject: `[${tag}] ${params.subject} — ${params.customerName}`,
    text: `New Website Message [${tag}] from ${params.customerName} (${params.customerEmail})\nSubject: ${params.subject}\n\n${params.message}`,
    html,
  });
}

export async function sendBookingConfirmationEmail(params: {
  toCustomerEmail: string;
  customerName: string;
  referenceCode: string;
  serviceType: string;
  scheduledDate: string;
  startTime: string;
  endTime: string;
  postcode: string;
  statusLabel: string;
  idempotencyKey?: string;
}): Promise<SendEmailResult[]> {
  const html = wrapEmailLayout(
    `Booking Confirmation [${params.referenceCode}]`,
    `
      <p>Hello ${escapeHtml(params.customerName)},</p>
      <p>Your cleaning appointment with <strong>Exclusive Cleaning Solutions</strong> has been recorded.</p>
      <table width="100%" cellpadding="6" cellspacing="0" style="background:#F8FAFC;border-radius:10px;border:1px solid #E5E9F0;font-size:13px;">
        <tr><td><strong>Booking Ref:</strong></td><td>${escapeHtml(params.referenceCode)}</td></tr>
        <tr><td><strong>Service:</strong></td><td>${escapeHtml(params.serviceType)}</td></tr>
        <tr><td><strong>Date:</strong></td><td>${escapeHtml(params.scheduledDate)}</td></tr>
        <tr><td><strong>Time Window:</strong></td><td>${escapeHtml(params.startTime.slice(0, 5))} – ${escapeHtml(params.endTime.slice(0, 5))}</td></tr>
        <tr><td><strong>Postcode:</strong></td><td>${escapeHtml(params.postcode)}</td></tr>
        <tr><td><strong>Status:</strong></td><td>${escapeHtml(params.statusLabel)}</td></tr>
      </table>
      <p style="margin-top:16px;">If you need to make changes, simply reply to this email or call ${escapeHtml("+44 7848 116898")}.</p>
    `
  );

  const customerResult = await sendTransactionalEmail({
    to: params.toCustomerEmail,
    subject: `[${params.referenceCode}] Booking Details — Exclusive Cleaning Solutions`,
    text: `Hello ${params.customerName},\nBooking Ref: ${params.referenceCode}\nService: ${params.serviceType}\nDate: ${params.scheduledDate} (${params.startTime.slice(0, 5)}–${params.endTime.slice(0, 5)})\nPostcode: ${params.postcode}\nStatus: ${params.statusLabel}`,
    html,
    idempotencyKey: params.idempotencyKey ? `${params.idempotencyKey}:customer` : undefined,
  });

  const adminResult = await sendTransactionalEmail({
    to: env.BUSINESS_EMAIL,
    replyTo: params.toCustomerEmail,
    subject: `[${params.referenceCode}] Booking Scheduled — ${params.customerName}`,
    text: `Booking ${params.referenceCode} for ${params.customerName} (${params.toCustomerEmail}) on ${params.scheduledDate} ${params.startTime.slice(0, 5)}-${params.endTime.slice(0, 5)} (${params.serviceType}, ${params.postcode}).`,
    idempotencyKey: params.idempotencyKey ? `${params.idempotencyKey}:admin` : undefined,
  });

  return [customerResult, adminResult];
}
