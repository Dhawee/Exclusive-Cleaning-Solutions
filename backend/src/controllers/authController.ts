import { NextFunction, Request, Response } from "express";
import { query, withTransaction } from "../config/database";
import { env } from "../config/env";
import { ALL_PERMISSION_KEYS } from "../config/permissions";
import { createAdminSessionRecord } from "../middleware/auth";
import { AppError } from "../middleware/errorHandler";
import { recordAuditLog } from "../services/auditService";
import { sendAdminOtpEmail, sendPasswordChangedAlert } from "../services/emailService";
import { createNotification } from "../services/notificationService";
import {
  generateNumericOtp,
  generateOpaqueToken,
  hashOtp,
  hashPassword,
  hashToken,
  signSessionJwt,
  signSseJwt,
  verifyOtpHash,
  verifyPassword,
} from "../utils/crypto";
import { normalizeEmail } from "../utils/references";
import {
  activateAdminAccountSchema,
  adminLoginSchema,
  otpRequestSchema,
  otpResetSchema,
  otpVerifySchema,
} from "../utils/validation";

export async function adminLogin(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const parsed = adminLoginSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ success: false, message: "Please provide a valid email and password." });
      return;
    }

    const email = normalizeEmail(parsed.data.email);
    const adminRes = await query<{
      id: string;
      full_name: string;
      email: string;
      phone: string | null;
      password_hash: string | null;
      role_name: string;
      is_main_admin: boolean;
      is_active: boolean;
      token_version: number;
    }>(
      `SELECT id, full_name, email, phone, password_hash, role_name, is_main_admin, is_active, token_version
       FROM public.administrators WHERE LOWER(email) = $1 AND deleted_at IS NULL LIMIT 1`,
      [email]
    );

    const admin = adminRes.rows[0];
    if (!admin || !admin.password_hash) {
      await recordAuditLog({
        actorEmail: email,
        action: "admin_login_failed",
        resourceType: "auth",
        details: { reason: "unknown_or_unactivated_account" },
        ipAddress: req.ip,
        userAgent: req.get("user-agent"),
        status: "failure",
      });
      res.status(401).json({ success: false, message: "Invalid email address or password." });
      return;
    }

    if (!admin.is_active) {
      await recordAuditLog({
        adminId: admin.id,
        actorEmail: email,
        action: "admin_login_blocked_inactive",
        resourceType: "auth",
        ipAddress: req.ip,
        userAgent: req.get("user-agent"),
        status: "denied",
      });
      res.status(403).json({ success: false, message: "This administrator account has been deactivated." });
      return;
    }

    const passwordValid = await verifyPassword(parsed.data.password, admin.password_hash);
    if (!passwordValid) {
      await recordAuditLog({
        adminId: admin.id,
        actorEmail: email,
        action: "admin_login_failed",
        resourceType: "auth",
        details: { reason: "invalid_password" },
        ipAddress: req.ip,
        userAgent: req.get("user-agent"),
        status: "failure",
      });
      res.status(401).json({ success: false, message: "Invalid email address or password." });
      return;
    }

    const sessionId = await createAdminSessionRecord(
      admin.id,
      generateOpaqueToken(24),
      req.ip,
      req.get("user-agent"),
      env.ADMIN_SESSION_TTL_HOURS
    );

    await query(`UPDATE public.administrators SET last_login_at = NOW() WHERE id = $1`, [admin.id]);

    let permissions: string[];
    if (admin.is_main_admin) {
      permissions = [...ALL_PERMISSION_KEYS];
    } else {
      const permRes = await query<{ permission_key: string }>(
        `SELECT permission_key FROM public.administrator_permissions WHERE admin_id = $1 AND granted = TRUE`,
        [admin.id]
      );
      permissions = permRes.rows.map((p) => p.permission_key);
    }

    const token = signSessionJwt({
      sub: admin.id,
      sid: sessionId,
      tv: admin.token_version,
    });

    await recordAuditLog({
      adminId: admin.id,
      actorEmail: admin.email,
      action: "admin_login_success",
      resourceType: "auth",
      resourceId: sessionId,
      ipAddress: req.ip,
      userAgent: req.get("user-agent"),
      status: "success",
    });

    res.json({
      success: true,
      token,
      admin: {
        id: admin.id,
        fullName: admin.full_name,
        email: admin.email,
        phone: admin.phone,
        roleName: admin.role_name,
        isMainAdmin: admin.is_main_admin,
        permissions,
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function adminLogout(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    if (req.admin) {
      await query(`UPDATE public.admin_sessions SET revoked_at = NOW() WHERE id = $1`, [req.admin.sessionId]);
      await recordAuditLog({
        adminId: req.admin.id,
        actorEmail: req.admin.email,
        action: "admin_logout",
        resourceType: "auth",
        resourceId: req.admin.sessionId,
        ipAddress: req.ip,
        userAgent: req.get("user-agent"),
      });
    }
    res.json({ success: true, message: "Signed out successfully." });
  } catch (err) {
    next(err);
  }
}

export async function getAdminMe(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const admin = req.admin!;
    const unreadRes = await query<{ cnt: string }>(
      `SELECT COUNT(*)::text AS cnt FROM public.notifications
       WHERE is_read = FALSE AND (recipient_admin_id IS NULL OR recipient_admin_id = $1)`,
      [admin.id]
    );

    res.json({
      success: true,
      admin: {
        id: admin.id,
        fullName: admin.fullName,
        email: admin.email,
        phone: admin.phone,
        roleName: admin.roleName,
        isMainAdmin: admin.isMainAdmin,
        permissions: Array.from(admin.permissions),
      },
      unreadNotifications: Number(unreadRes.rows[0]?.cnt || 0),
    });
  } catch (err) {
    next(err);
  }
}

export async function issueSseToken(req: Request, res: Response): Promise<void> {
  const admin = req.admin!;
  const sseToken = signSseJwt({
    sub: admin.id,
    sid: admin.sessionId,
    tv: admin.tokenVersion,
  });
  res.json({ success: true, sseToken });
}

export async function requestPasswordResetOtp(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const parsed = otpRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ success: false, message: "Please provide a valid email address." });
      return;
    }

    const email = normalizeEmail(parsed.data.email);
    const genericMessage =
      "If an eligible administrator account exists for that email address, a verification code has been sent.";

    const adminRes = await query<{ id: string; full_name: string; email: string; is_active: boolean }>(
      `SELECT id, full_name, email, is_active FROM public.administrators WHERE LOWER(email) = $1 LIMIT 1`,
      [email]
    );

    const admin = adminRes.rows[0];
    if (!admin || !admin.is_active) {
      await recordAuditLog({
        actorEmail: email,
        action: "otp_request_ignored",
        resourceType: "auth",
        details: { reason: "not_found_or_inactive" },
        ipAddress: req.ip,
        userAgent: req.get("user-agent"),
        status: "failure",
      });
      res.json({ success: true, message: genericMessage });
      return;
    }

    // Cooldown check
    const recentRes = await query<{ created_at: Date }>(
      `SELECT created_at FROM public.admin_password_otps
       WHERE admin_id = $1
       ORDER BY created_at DESC LIMIT 1`,
      [admin.id]
    );
    if (recentRes.rows[0]) {
      const elapsedSec = (Date.now() - new Date(recentRes.rows[0].created_at).getTime()) / 1000;
      if (elapsedSec < env.OTP_REQUEST_COOLDOWN_SECONDS) {
        res.status(429).json({
          success: false,
          message: `Please wait ${Math.ceil(env.OTP_REQUEST_COOLDOWN_SECONDS - elapsedSec)} seconds before requesting another OTP.`,
        });
        return;
      }
    }

    const otp = generateNumericOtp(6);
    const otpHash = hashOtp(otp, admin.id);
    const expiresAt = new Date(Date.now() + env.OTP_EXPIRY_MINUTES * 60 * 1000);

    await withTransaction(async (client) => {
      // Invalidate any previous unused OTPs for this admin
      await client.query(
        `UPDATE public.admin_password_otps
         SET invalidated_at = NOW()
         WHERE admin_id = $1 AND used_at IS NULL AND invalidated_at IS NULL`,
        [admin.id]
      );

      await client.query(
        `INSERT INTO public.admin_password_otps (admin_id, otp_hash, max_attempts, expires_at, requested_ip)
         VALUES ($1, $2, $3, $4, $5)`,
        [admin.id, otpHash, env.OTP_MAX_ATTEMPTS, expiresAt, req.ip || null]
      );
    });

    await sendAdminOtpEmail({
      email: admin.email,
      fullName: admin.full_name,
      otp,
      expiryMinutes: env.OTP_EXPIRY_MINUTES,
    });

    await recordAuditLog({
      adminId: admin.id,
      actorEmail: admin.email,
      action: "otp_requested",
      resourceType: "auth",
      ipAddress: req.ip,
      userAgent: req.get("user-agent"),
      status: "success",
    });

    res.json({ success: true, message: genericMessage });
  } catch (err) {
    next(err);
  }
}

async function validateOtpForAdmin(email: string, otp: string): Promise<{ adminId: string; otpId: string; fullName: string; email: string }> {
  const adminRes = await query<{ id: string; full_name: string; email: string; is_active: boolean }>(
    `SELECT id, full_name, email, is_active FROM public.administrators WHERE LOWER(email) = $1 LIMIT 1`,
    [normalizeEmail(email)]
  );
  const admin = adminRes.rows[0];
  if (!admin || !admin.is_active) {
    throw new AppError("Invalid or expired verification code.", 400, "INVALID_OTP");
  }

  const otpRes = await query<{
    id: string;
    otp_hash: string;
    attempts: number;
    max_attempts: number;
    expires_at: Date;
    used_at: Date | null;
    invalidated_at: Date | null;
  }>(
    `SELECT id, otp_hash, attempts, max_attempts, expires_at, used_at, invalidated_at
     FROM public.admin_password_otps
     WHERE admin_id = $1 AND used_at IS NULL AND invalidated_at IS NULL
     ORDER BY created_at DESC LIMIT 1`,
    [admin.id]
  );

  const otpRow = otpRes.rows[0];
  if (!otpRow) {
    throw new AppError("Invalid or expired verification code.", 400, "INVALID_OTP");
  }

  if (new Date(otpRow.expires_at) <= new Date()) {
    await query(`UPDATE public.admin_password_otps SET invalidated_at = NOW() WHERE id = $1`, [otpRow.id]);
    throw new AppError("This verification code has expired. Please request a new one.", 400, "OTP_EXPIRED");
  }

  if (otpRow.attempts >= otpRow.max_attempts) {
    await query(`UPDATE public.admin_password_otps SET invalidated_at = NOW() WHERE id = $1`, [otpRow.id]);
    throw new AppError("Maximum OTP attempts exceeded. Please request a new code.", 429, "OTP_LOCKED");
  }

  const matches = verifyOtpHash(otp, admin.id, otpRow.otp_hash);
  if (!matches) {
    await query(`UPDATE public.admin_password_otps SET attempts = attempts + 1 WHERE id = $1`, [otpRow.id]);
    throw new AppError("Invalid verification code.", 400, "INVALID_OTP");
  }

  return { adminId: admin.id, otpId: otpRow.id, fullName: admin.full_name, email: admin.email };
}

export async function verifyPasswordResetOtp(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const parsed = otpVerifySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ success: false, message: "Please provide a valid email and 6-digit OTP." });
      return;
    }

    await validateOtpForAdmin(parsed.data.email, parsed.data.otp);
    res.json({ success: true, message: "OTP verified. You may now set a new password." });
  } catch (err) {
    next(err);
  }
}

export async function resetPasswordWithOtp(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const parsed = otpResetSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        errors: parsed.error.flatten().fieldErrors,
        message: parsed.error.issues[0]?.message || "Invalid password reset details.",
      });
      return;
    }

    const verified = await validateOtpForAdmin(parsed.data.email, parsed.data.otp);
    const newHash = await hashPassword(parsed.data.newPassword);

    await withTransaction(async (client) => {
      // Atomic single-use OTP consumption
      const consumed = await client.query(
        `UPDATE public.admin_password_otps
         SET used_at = NOW()
         WHERE id = $1 AND used_at IS NULL AND invalidated_at IS NULL`,
        [verified.otpId]
      );
      if (consumed.rowCount === 0) {
        throw new AppError("This verification code has already been used.", 400, "OTP_ALREADY_USED");
      }

      await client.query(
        `UPDATE public.administrators
         SET password_hash = $2, token_version = token_version + 1
         WHERE id = $1`,
        [verified.adminId, newHash]
      );

      await client.query(
        `UPDATE public.admin_sessions SET revoked_at = NOW() WHERE admin_id = $1 AND revoked_at IS NULL`,
        [verified.adminId]
      );
    });

    await recordAuditLog({
      adminId: verified.adminId,
      actorEmail: verified.email,
      action: "admin_password_reset_completed",
      resourceType: "auth",
      ipAddress: req.ip,
      userAgent: req.get("user-agent"),
      status: "success",
    });

    await createNotification({
      recipientAdminId: verified.adminId,
      type: "security_alert",
      title: "Password Reset Completed",
      body: "Your administrator password was recently reset via email OTP.",
    });

    await sendPasswordChangedAlert({ email: verified.email, fullName: verified.fullName });

    res.json({
      success: true,
      message: "Your password has been updated. You can now sign in with your new password.",
    });
  } catch (err) {
    next(err);
  }
}

export async function activateInvitedAdmin(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const parsed = activateAdminAccountSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: parsed.error.issues[0]?.message || "Invalid activation request.",
      });
      return;
    }

    const tokenHash = hashToken(parsed.data.token);
    const adminRes = await query<{
      id: string;
      email: string;
      full_name: string;
      invitation_expires_at: Date | null;
    }>(
      `SELECT id, email, full_name, invitation_expires_at
       FROM public.administrators
       WHERE invitation_token_hash = $1 LIMIT 1`,
      [tokenHash]
    );

    const admin = adminRes.rows[0];
    if (!admin || !admin.invitation_expires_at || new Date(admin.invitation_expires_at) <= new Date()) {
      res.status(400).json({ success: false, message: "Invitation link is invalid or has expired." });
      return;
    }

    const passwordHash = await hashPassword(parsed.data.password);
    await query(
      `UPDATE public.administrators
       SET password_hash = $2, invitation_token_hash = NULL, invitation_expires_at = NULL,
           is_active = TRUE, token_version = token_version + 1
       WHERE id = $1`,
      [admin.id, passwordHash]
    );

    await recordAuditLog({
      adminId: admin.id,
      actorEmail: admin.email,
      action: "admin_account_activated",
      resourceType: "administrator",
      resourceId: admin.id,
      ipAddress: req.ip,
      userAgent: req.get("user-agent"),
    });

    res.json({ success: true, message: "Account activated! You can now sign in at /admin." });
  } catch (err) {
    next(err);
  }
}
