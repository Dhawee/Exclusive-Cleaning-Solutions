import { NextFunction, Request, Response } from "express";
import { z } from "zod";
import { query, withTransaction } from "../config/database";
import { env } from "../config/env";
import { ALL_PERMISSION_KEYS, isValidPermissionKey, PERMISSION_CATALOG, ROLE_TEMPLATES } from "../config/permissions";
import { AppError } from "../middleware/errorHandler";
import { recordAuditLog } from "../services/auditService";
import { sendAdminInvitationEmail } from "../services/emailService";
import { generateOpaqueToken, hashToken } from "../utils/crypto";
import { normalizeEmail } from "../utils/references";
import { softDeleteByType } from "./trashController";

const createAdminSchema = z.object({
  fullName: z.string().trim().min(2).max(100),
  email: z.string().trim().email(),
  phone: z.string().trim().max(25).optional(),
  roleName: z.string().trim().min(2).max(60).default("Administrator"),
  permissions: z.array(z.string()).default([]),
});

const updateAdminSchema = z.object({
  fullName: z.string().trim().min(2).max(100).optional(),
  email: z.string().trim().email().optional(),
  phone: z.string().trim().max(25).nullable().optional(),
  roleName: z.string().trim().min(2).max(60).optional(),
  isActive: z.boolean().optional(),
  permissions: z.array(z.string()).optional(),
});

export async function getPermissionCatalog(_req: Request, res: Response): Promise<void> {
  res.json({
    success: true,
    catalog: PERMISSION_CATALOG,
    roleTemplates: ROLE_TEMPLATES,
  });
}

export async function listAdministrators(_req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const adminsRes = await query<{
      id: string;
      full_name: string;
      email: string;
      phone: string | null;
      role_name: string;
      is_main_admin: boolean;
      is_active: boolean;
      password_hash: string | null;
      last_login_at: Date | null;
      created_at: Date;
    }>(
      `SELECT id, full_name, email, phone, role_name, is_main_admin, is_active,
              (password_hash IS NOT NULL) AS has_password, last_login_at, created_at
       FROM public.administrators
       WHERE deleted_at IS NULL
       ORDER BY is_main_admin DESC, created_at ASC`
    );

    const permsRes = await query<{ admin_id: string; permission_key: string }>(
      `SELECT admin_id, permission_key FROM public.administrator_permissions WHERE granted = TRUE`
    );

    const permsByAdmin = new Map<string, string[]>();
    for (const row of permsRes.rows) {
      const list = permsByAdmin.get(row.admin_id) || [];
      list.push(row.permission_key);
      permsByAdmin.set(row.admin_id, list);
    }

    const administrators = adminsRes.rows.map((a) => ({
      id: a.id,
      fullName: a.full_name,
      email: a.email,
      phone: a.phone,
      roleName: a.role_name,
      isMainAdmin: a.is_main_admin,
      isActive: a.is_active,
      hasActivated: Boolean((a as unknown as { has_password: boolean }).has_password),
      lastLoginAt: a.last_login_at,
      createdAt: a.created_at,
      permissions: a.is_main_admin ? ALL_PERMISSION_KEYS : permsByAdmin.get(a.id) || [],
    }));

    res.json({ success: true, administrators });
  } catch (err) {
    next(err);
  }
}

export async function createAdministrator(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const parsed = createAdminSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ success: false, message: "Invalid administrator details." });
      return;
    }

    const actor = req.admin!;
    const email = normalizeEmail(parsed.data.email);
    const validPermissions = parsed.data.permissions.filter(
      (k) => isValidPermissionKey(k) && !PERMISSION_CATALOG.find((p) => p.key === k)?.mainAdminOnly
    );

    const rawInviteToken = generateOpaqueToken(32);
    const inviteHash = hashToken(rawInviteToken);
    const inviteExpiry = new Date(Date.now() + 48 * 60 * 60 * 1000);

    const created = await withTransaction(async (client) => {
      const dup = await client.query(`SELECT id FROM public.administrators WHERE LOWER(email) = $1`, [email]);
      if (dup.rows.length > 0) {
        throw new AppError("An administrator with this email already exists.", 409, "DUPLICATE_EMAIL");
      }

      const insertRes = await client.query<{ id: string }>(
        `INSERT INTO public.administrators (
          full_name, email, phone, role_name, is_main_admin, is_active,
          invitation_token_hash, invitation_expires_at, created_by
        ) VALUES ($1, $2, $3, $4, FALSE, TRUE, $5, $6, $7)
        RETURNING id`,
        [
          parsed.data.fullName,
          email,
          parsed.data.phone || null,
          parsed.data.roleName,
          inviteHash,
          inviteExpiry,
          actor.id,
        ]
      );
      const newAdminId = insertRes.rows[0].id;

      for (const perm of validPermissions) {
        await client.query(
          `INSERT INTO public.administrator_permissions (admin_id, permission_key, granted, granted_by)
           VALUES ($1, $2, TRUE, $3)`,
          [newAdminId, perm, actor.id]
        );
      }

      return newAdminId;
    });

    const primaryFrontend = env.FRONTEND_URL.split(",")[0].trim().replace(/\/+$/, "");
    const activationUrl = `${primaryFrontend}/admin/setup-account?token=${rawInviteToken}`;

    await sendAdminInvitationEmail({
      email,
      fullName: parsed.data.fullName,
      roleName: parsed.data.roleName,
      activationUrl,
    });

    await recordAuditLog({
      adminId: actor.id,
      actorEmail: actor.email,
      action: "admin_created",
      resourceType: "administrator",
      resourceId: created,
      details: { targetEmail: email, roleName: parsed.data.roleName, permissions: validPermissions },
      ipAddress: req.ip,
      userAgent: req.get("user-agent"),
    });

    res.status(201).json({
      success: true,
      adminId: created,
      message: `Administrator created and invitation email dispatched to ${email}.`,
    });
  } catch (err) {
    next(err);
  }
}

export async function updateAdministrator(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const targetId = String(req.params.id);
    const parsed = updateAdminSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ success: false, message: "Invalid update payload." });
      return;
    }

    const actor = req.admin!;
    const targetRes = await query<{ id: string; email: string; is_main_admin: boolean; is_active: boolean }>(
      `SELECT id, email, is_main_admin, is_active FROM public.administrators WHERE id = $1 AND deleted_at IS NULL`,
      [targetId]
    );
    const target = targetRes.rows[0];
    if (!target) {
      throw new AppError("Administrator not found.", 404);
    }

    // Protect Main Administrator account against deactivation or privilege tampering
    if (target.is_main_admin) {
      if (parsed.data.isActive === false) {
        throw new AppError("The Main Administrator account cannot be deactivated.", 403, "MAIN_ADMIN_PROTECTED");
      }
      if (parsed.data.permissions !== undefined) {
        throw new AppError("The Main Administrator always retains full system permissions.", 403, "MAIN_ADMIN_PROTECTED");
      }
      if (!actor.isMainAdmin) {
        throw new AppError("Only the Main Administrator can modify Main Administrator details.", 403, "MAIN_ADMIN_PROTECTED");
      }
    }

    await withTransaction(async (client) => {
      const normalizedNewEmail = parsed.data.email ? normalizeEmail(parsed.data.email) : null;
      if (normalizedNewEmail && normalizedNewEmail !== normalizeEmail(target.email)) {
        const dup = await client.query(`SELECT id FROM public.administrators WHERE LOWER(email) = $1 AND id != $2`, [
          normalizedNewEmail,
          targetId,
        ]);
        if (dup.rows.length > 0) {
          throw new AppError("Another administrator with this email already exists.", 409, "DUPLICATE_EMAIL");
        }
      }

      const shouldRevokeSessions =
        parsed.data.isActive === false || parsed.data.permissions !== undefined || Boolean(normalizedNewEmail && normalizedNewEmail !== normalizeEmail(target.email));

      await client.query(
        `UPDATE public.administrators
         SET full_name = COALESCE($2, full_name),
             email = COALESCE($3, email),
             phone = CASE WHEN $4::text IS NOT NULL THEN $4 ELSE phone END,
             role_name = COALESCE($5, role_name),
             is_active = COALESCE($6, is_active),
             token_version = CASE WHEN $7 THEN token_version + 1 ELSE token_version END
         WHERE id = $1`,
        [
          targetId,
          parsed.data.fullName ?? null,
          normalizedNewEmail,
          parsed.data.phone === undefined ? null : parsed.data.phone,
          parsed.data.roleName ?? null,
          parsed.data.isActive ?? null,
          shouldRevokeSessions,
        ]
      );

      if (parsed.data.permissions !== undefined) {
        await client.query(`DELETE FROM public.administrator_permissions WHERE admin_id = $1`, [targetId]);
        const validPerms = parsed.data.permissions.filter(
          (k) => isValidPermissionKey(k) && !PERMISSION_CATALOG.find((p) => p.key === k)?.mainAdminOnly
        );
        for (const perm of validPerms) {
          await client.query(
            `INSERT INTO public.administrator_permissions (admin_id, permission_key, granted, granted_by)
             VALUES ($1, $2, TRUE, $3)`,
            [targetId, perm, actor.id]
          );
        }
      }

      if (parsed.data.isActive === false) {
        await client.query(
          `UPDATE public.admin_sessions SET revoked_at = NOW() WHERE admin_id = $1 AND revoked_at IS NULL`,
          [targetId]
        );
      }
    });

    await recordAuditLog({
      adminId: actor.id,
      actorEmail: actor.email,
      action: "admin_updated",
      resourceType: "administrator",
      resourceId: targetId,
      resourceReference: parsed.data.email ? normalizeEmail(parsed.data.email) : target.email,
      details: { targetEmail: target.email, changes: parsed.data },
      ipAddress: req.ip,
      userAgent: req.get("user-agent"),
    });

    res.json({ success: true, message: "Administrator updated successfully." });
  } catch (err) {
    next(err);
  }
}

export async function deleteAdministrator(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const targetId = String(req.params.id);
    const deleted = await softDeleteByType("administrator", targetId, req);
    res.json({
      success: true,
      message: `Administrator ${deleted.label} moved to Trash.`,
    });
  } catch (err) {
    next(err);
  }
}

export async function resendAdminInvite(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const targetId = String(req.params.id);
    const actor = req.admin!;
    const adminRes = await query<{ id: string; email: string; full_name: string; role_name: string }>(
      `SELECT id, email, full_name, role_name FROM public.administrators WHERE id = $1`,
      [targetId]
    );
    const target = adminRes.rows[0];
    if (!target) throw new AppError("Administrator not found.", 404);

    const rawInviteToken = generateOpaqueToken(32);
    const inviteHash = hashToken(rawInviteToken);
    const inviteExpiry = new Date(Date.now() + 48 * 60 * 60 * 1000);

    await query(
      `UPDATE public.administrators SET invitation_token_hash = $2, invitation_expires_at = $3 WHERE id = $1`,
      [targetId, inviteHash, inviteExpiry]
    );

    const primaryFrontend = env.FRONTEND_URL.split(",")[0].trim().replace(/\/+$/, "");
    const activationUrl = `${primaryFrontend}/admin/setup-account?token=${rawInviteToken}`;

    await sendAdminInvitationEmail({
      email: target.email,
      fullName: target.full_name,
      roleName: target.role_name,
      activationUrl,
    });

    await recordAuditLog({
      adminId: actor.id,
      actorEmail: actor.email,
      action: "admin_invite_resent",
      resourceType: "administrator",
      resourceId: targetId,
      ipAddress: req.ip,
    });

    res.json({ success: true, message: `Invitation resent to ${target.email}.` });
  } catch (err) {
    next(err);
  }
}

export async function listAuditLogs(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const adminId = typeof req.query.adminId === "string" ? req.query.adminId : null;
    const action = typeof req.query.action === "string" ? req.query.action : null;
    const status = typeof req.query.status === "string" ? req.query.status : null;
    const limit = Math.min(Number(req.query.limit || 100), 500);

    const conditions: string[] = [];
    const params: unknown[] = [];

    if (adminId) {
      params.push(adminId);
      conditions.push(`l.admin_id = $${params.length}`);
    }
    if (action) {
      params.push(`%${action}%`);
      conditions.push(`l.action ILIKE $${params.length}`);
    }
    if (status) {
      params.push(status);
      conditions.push(`l.status = $${params.length}`);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";
    params.push(limit);

    const logsRes = await query(
      `SELECT l.id, l.admin_id, l.actor_email, l.action, l.resource_type, l.resource_id,
              COALESCE(
                l.resource_reference,
                q.reference_code,
                b.reference_code,
                conv.reference_code,
                c.email,
                a2.email,
                l.details->>'referenceCode'
              ) AS resolved_resource_reference,
              l.details, l.status, l.created_at,
              a.full_name AS admin_name
       FROM public.audit_logs l
       LEFT JOIN public.administrators a ON a.id = l.admin_id
       LEFT JOIN public.quote_requests q ON l.resource_type IN ('quote_request', 'quote') AND l.resource_id ~ '^[0-9a-fA-F-]{36}$' AND q.id = l.resource_id::uuid
       LEFT JOIN public.bookings b ON l.resource_type = 'booking' AND l.resource_id ~ '^[0-9a-fA-F-]{36}$' AND b.id = l.resource_id::uuid
       LEFT JOIN public.conversations conv ON l.resource_type = 'conversation' AND l.resource_id ~ '^[0-9a-fA-F-]{36}$' AND conv.id = l.resource_id::uuid
       LEFT JOIN public.customers c ON l.resource_type = 'customer' AND l.resource_id ~ '^[0-9a-fA-F-]{36}$' AND c.id = l.resource_id::uuid
       LEFT JOIN public.administrators a2 ON l.resource_type = 'administrator' AND l.resource_id ~ '^[0-9a-fA-F-]{36}$' AND a2.id = l.resource_id::uuid
       ${whereClause}
       ORDER BY l.created_at DESC
       LIMIT $${params.length}`,
      params
    );

    res.json({ success: true, logs: logsRes.rows });
  } catch (err) {
    next(err);
  }
}

export async function getDashboardStats(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const from = typeof req.query.from === "string" && req.query.from ? req.query.from : null;
    const to = typeof req.query.to === "string" && req.query.to ? req.query.to : null;

    const dateFilter = (col: string, extraClauses: string[] = []) => {
      const clauses: string[] = [...extraClauses];
      const vals: unknown[] = [];
      if (from) {
        vals.push(from);
        clauses.push(`${col} >= $${vals.length}::date`);
      }
      if (to) {
        vals.push(to);
        clauses.push(`${col} < ($${vals.length}::date + INTERVAL '1 day')`);
      }
      return { where: clauses.length ? `WHERE ${clauses.join(" AND ")}` : "", vals };
    };

    const qDate = dateFilter("created_at", ["deleted_at IS NULL"]);
    const bDate = dateFilter("created_at", ["deleted_at IS NULL"]);
    const cDate = dateFilter("created_at", ["deleted_at IS NULL"]);
    const qCompletedFilter = dateFilter("q.created_at", [
      "q.deleted_at IS NULL",
      "q.status = 'completed'",
      "NOT EXISTS (SELECT 1 FROM public.bookings b WHERE b.quote_request_id = q.id AND b.deleted_at IS NULL AND (b.status = 'completed' OR b.service_job_status = 'completed'))",
    ]);
    const bCompletedFilter = dateFilter("created_at", [
      "deleted_at IS NULL",
      "(status = 'completed' OR service_job_status = 'completed')",
    ]);

    const [
      quoteStats,
      bookingStats,
      serviceStats,
      convStats,
      customerCount,
      overdueQuotes,
      recentActivity,
      dailyTrend,
      completedBookingsCount,
      completedStandaloneQuotesCount,
    ] = await Promise.all([
      query<{ status: string; cnt: string }>(
        `SELECT status, COUNT(*)::text AS cnt FROM public.quote_requests ${qDate.where} GROUP BY status`,
        qDate.vals
      ),
      query<{ status: string; cnt: string }>(
        `SELECT status, COUNT(*)::text AS cnt FROM public.bookings ${bDate.where} GROUP BY status`,
        bDate.vals
      ),
      query<{ service_job_status: string; cnt: string }>(
        `SELECT service_job_status, COUNT(*)::text AS cnt FROM public.bookings ${bDate.where} GROUP BY service_job_status`,
        bDate.vals
      ),
      query<{ status: string; cnt: string }>(
        `SELECT status, COUNT(*)::text AS cnt FROM public.conversations ${cDate.where} GROUP BY status`,
        cDate.vals
      ),
      query<{ cnt: string }>(
        `SELECT COUNT(*)::text AS cnt FROM public.customers WHERE is_archived = FALSE AND deleted_at IS NULL`
      ),
      query<{ cnt: string }>(
        `SELECT COUNT(*)::text AS cnt FROM public.quote_requests
         WHERE deleted_at IS NULL AND status IN ('new', 'pending') AND created_at < NOW() - INTERVAL '24 hours'`
      ),
      query(
        `SELECT l.id, l.action, l.actor_email, l.resource_type, l.resource_id,
                COALESCE(l.resource_reference, q.reference_code, b.reference_code, conv.reference_code, l.details->>'referenceCode') AS resolved_resource_reference,
                l.created_at
         FROM public.audit_logs l
         LEFT JOIN public.quote_requests q ON l.resource_type IN ('quote_request', 'quote') AND l.resource_id ~ '^[0-9a-fA-F-]{36}$' AND q.id = l.resource_id::uuid
         LEFT JOIN public.bookings b ON l.resource_type = 'booking' AND l.resource_id ~ '^[0-9a-fA-F-]{36}$' AND b.id = l.resource_id::uuid
         LEFT JOIN public.conversations conv ON l.resource_type = 'conversation' AND l.resource_id ~ '^[0-9a-fA-F-]{36}$' AND conv.id = l.resource_id::uuid
         ORDER BY l.created_at DESC LIMIT 12`
      ),
      query<{ day: string; quotes: string; bookings: string }>(
        `SELECT d::date::text AS day,
                (SELECT COUNT(*) FROM public.quote_requests q WHERE q.deleted_at IS NULL AND q.created_at::date = d::date)::text AS quotes,
                (SELECT COUNT(*) FROM public.bookings b WHERE b.deleted_at IS NULL AND b.created_at::date = d::date)::text AS bookings
         FROM generate_series(CURRENT_DATE - INTERVAL '13 days', CURRENT_DATE, INTERVAL '1 day') AS d
         ORDER BY d ASC`
      ),
      query<{ cnt: string }>(
        `SELECT COUNT(*)::text AS cnt FROM public.bookings ${bCompletedFilter.where}`,
        bCompletedFilter.vals
      ),
      query<{ cnt: string }>(
        `SELECT COUNT(*)::text AS cnt FROM public.quote_requests q ${qCompletedFilter.where}`,
        qCompletedFilter.vals
      ),
    ]);

    const toMap = (rows: Array<{ cnt: string; status?: string; service_job_status?: string }>) => {
      const m: Record<string, number> = {};
      let total = 0;
      for (const r of rows) {
        const key = r.status || r.service_job_status || "unknown";
        const count = Number(r.cnt);
        m[key] = count;
        total += count;
      }
      return { total, byStatus: m };
    };

    const quotes = toMap(quoteStats.rows);
    const bookings = toMap(bookingStats.rows);
    const services = toMap(serviceStats.rows);
    const conversations = toMap(convStats.rows);

    res.json({
      success: true,
      summary: {
        totalCustomers: Number(customerCount.rows[0]?.cnt || 0),
        totalQuotes: quotes.total,
        newQuotes: quotes.byStatus.new || 0,
        pendingQuotes: quotes.byStatus.pending || 0,
        inProgressQuotes: quotes.byStatus.in_progress || 0,
        awaitingCustomerQuotes: quotes.byStatus.awaiting_customer || 0,
        quotedCount: quotes.byStatus.quoted || 0,
        approvedQuotes: quotes.byStatus.approved || 0,
        overduePendingQuotes: Number(overdueQuotes.rows[0]?.cnt || 0),
        totalBookings: bookings.total,
        awaitingConfirmationBookings:
          (bookings.byStatus.new_booking || 0) + (bookings.byStatus.pending_confirmation || 0),
        confirmedBookings: bookings.byStatus.confirmed || 0,
        scheduledBookings: bookings.byStatus.scheduled || 0,
        inProgressServices: services.byStatus.in_progress || 0,
        completedServices:
          Number(completedBookingsCount.rows[0]?.cnt || 0) +
          Number(completedStandaloneQuotesCount.rows[0]?.cnt || 0),
        cancelledTotal: (quotes.byStatus.cancelled || 0) + (bookings.byStatus.cancelled || 0),
        unresolvedMessages:
          (conversations.byStatus.unread || 0) +
          (conversations.byStatus.pending_response || 0),
      },
      breakdowns: {
        quotes: quotes.byStatus,
        bookings: bookings.byStatus,
        services: services.byStatus,
        conversations: conversations.byStatus,
      },
      dailyTrend: dailyTrend.rows.map((r) => ({
        day: r.day,
        quotes: Number(r.quotes),
        bookings: Number(r.bookings),
      })),
      recentActivity: recentActivity.rows,
    });
  } catch (err) {
    next(err);
  }
}
