import { NextFunction, Request, Response } from "express";
import { query } from "../config/database";
import { ALL_PERMISSION_KEYS } from "../config/permissions";
import { hashToken, verifyAdminJwt } from "../utils/crypto";

export interface AuthenticatedAdmin {
  id: string;
  fullName: string;
  email: string;
  phone: string | null;
  roleName: string;
  isMainAdmin: boolean;
  isActive: boolean;
  tokenVersion: number;
  sessionId: string;
  permissions: Set<string>;
}

declare global {
  namespace Express {
    interface Request {
      admin?: AuthenticatedAdmin;
    }
  }
}

export function extractBearerToken(req: Request): string | null {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith("Bearer ")) {
    return authHeader.slice(7).trim();
  }
  if (typeof req.query.sseToken === "string" && req.query.sseToken.length > 0) {
    return req.query.sseToken;
  }
  return null;
}

export async function authenticateAdmin(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const token = extractBearerToken(req);
    if (!token) {
      res.status(401).json({ success: false, message: "Authentication required." });
      return;
    }

    let payload;
    try {
      payload = verifyAdminJwt(token);
    } catch {
      res.status(401).json({ success: false, message: "Invalid or expired session token." });
      return;
    }

    // SSE endpoint accepts 'sse' tokens; regular routes require 'session' tokens
    const isSseRoute = req.path.endsWith("/events");
    if (!isSseRoute && payload.type !== "session") {
      res.status(401).json({ success: false, message: "Invalid token type." });
      return;
    }

    // Verify live session, admin status, token_version, and permissions in a single DB round-trip
    const adminResult = await query<{
      id: string;
      full_name: string;
      email: string;
      phone: string | null;
      role_name: string;
      is_main_admin: boolean;
      is_active: boolean;
      token_version: number;
      session_revoked_at: Date | null;
      session_expires_at: Date;
      permission_keys: string[] | null;
    }>(
      `SELECT a.id, a.full_name, a.email, a.phone, a.role_name, a.is_main_admin, a.is_active, a.token_version,
              s.revoked_at AS session_revoked_at, s.expires_at AS session_expires_at,
              CASE WHEN a.is_main_admin THEN NULL
                   ELSE ARRAY(SELECT permission_key FROM public.administrator_permissions WHERE admin_id = a.id AND granted = TRUE)
              END AS permission_keys
       FROM public.administrators a
       INNER JOIN public.admin_sessions s ON s.admin_id = a.id
       WHERE a.id = $1 AND s.id = $2 AND a.deleted_at IS NULL`,
      [payload.sub, payload.sid]
    );

    const row = adminResult.rows[0];
    if (!row) {
      res.status(401).json({ success: false, message: "Session not found." });
      return;
    }
    if (!row.is_active) {
      res.status(403).json({ success: false, message: "Your administrator account has been deactivated." });
      return;
    }
    if (row.session_revoked_at !== null || new Date(row.session_expires_at) <= new Date()) {
      res.status(401).json({ success: false, message: "Session has expired or been revoked." });
      return;
    }
    if (row.token_version !== payload.tv) {
      res.status(401).json({
        success: false,
        message: "Your permissions or security credentials changed. Please sign in again.",
      });
      return;
    }

    const permissions: Set<string> = row.is_main_admin
      ? new Set(ALL_PERMISSION_KEYS)
      : new Set(row.permission_keys || []);

    req.admin = {
      id: row.id,
      fullName: row.full_name,
      email: row.email,
      phone: row.phone,
      roleName: row.role_name,
      isMainAdmin: row.is_main_admin,
      isActive: row.is_active,
      tokenVersion: row.token_version,
      sessionId: payload.sid,
      permissions,
    };

    next();
  } catch (error) {
    next(error);
  }
}

export async function createAdminSessionRecord(
  adminId: string,
  rawSessionSecret: string,
  ipAddress: string | undefined,
  userAgent: string | undefined,
  ttlHours: number
): Promise<string> {
  const expiresAt = new Date(Date.now() + ttlHours * 60 * 60 * 1000);
  const res = await query<{ id: string }>(
    `INSERT INTO public.admin_sessions (admin_id, session_token_hash, ip_address, user_agent, expires_at)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING id`,
    [adminId, hashToken(rawSessionSecret), ipAddress || null, userAgent || null, expiresAt]
  );
  return res.rows[0].id;
}
