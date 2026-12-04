import { NextFunction, Request, Response } from "express";
import { query, withTransaction } from "../config/database";
import { AppError } from "../middleware/errorHandler";
import { recordAuditLog } from "../services/auditService";

export type TrashRecordType =
  | "quote"
  | "booking"
  | "customer"
  | "conversation"
  | "notification"
  | "administrator";

const TYPE_META: Record<
  TrashRecordType,
  { table: string; resourceType: string; deletePerm: string }
> = {
  quote: { table: "public.quote_requests", resourceType: "quote_request", deletePerm: "quotes.delete" },
  booking: { table: "public.bookings", resourceType: "booking", deletePerm: "bookings.delete" },
  customer: { table: "public.customers", resourceType: "customer", deletePerm: "customers.delete" },
  conversation: { table: "public.conversations", resourceType: "conversation", deletePerm: "communications.delete" },
  notification: { table: "public.notifications", resourceType: "notification", deletePerm: "notifications.manage" },
  administrator: { table: "public.administrators", resourceType: "administrator", deletePerm: "admins.delete" },
};

function parseTrashType(raw: string): TrashRecordType {
  if (raw in TYPE_META) return raw as TrashRecordType;
  throw new AppError("Unsupported record type for Trash operation.", 400);
}

export async function softDeleteByType(
  type: TrashRecordType,
  id: string,
  req: Request
): Promise<{ referenceCode: string; label: string }> {
  const actor = req.admin!;
  const meta = TYPE_META[type];

  if (type === "administrator") {
    if (!actor.isMainAdmin) {
      throw new AppError("Only the Main Administrator can delete administrator accounts.", 403);
    }
    if (id === actor.id) {
      throw new AppError("You cannot delete your own administrator account while signed in.", 400);
    }
  }

  const result = await withTransaction(async (client) => {
    if (type === "administrator") {
      const check = await client.query<{ is_main_admin: boolean; full_name: string; email: string }>(
        `SELECT is_main_admin, full_name, email FROM public.administrators WHERE id = $1 AND deleted_at IS NULL`,
        [id]
      );
      const target = check.rows[0];
      if (!target) throw new AppError("Administrator not found.", 404);
      if (target.is_main_admin) {
        throw new AppError("The Main Administrator account cannot be deleted.", 403, "MAIN_ADMIN_PROTECTED");
      }
      await client.query(
        `UPDATE public.administrators
         SET deleted_at = NOW(), deleted_by = $2, deleted_by_name = $3,
             is_active = FALSE, token_version = token_version + 1
         WHERE id = $1`,
        [id, actor.id, actor.fullName]
      );
      await client.query(
        `UPDATE public.admin_sessions SET revoked_at = NOW() WHERE admin_id = $1 AND revoked_at IS NULL`,
        [id]
      );
      return { referenceCode: target.email, label: target.full_name };
    }

    if (type === "customer") {
      const res = await client.query<{ full_name: string; email: string | null }>(
        `UPDATE public.customers
         SET deleted_at = NOW(), deleted_by = $2, deleted_by_name = $3, is_archived = TRUE
         WHERE id = $1 AND deleted_at IS NULL
         RETURNING full_name, email`,
        [id, actor.id, actor.fullName]
      );
      if (!res.rows[0]) throw new AppError("Customer not found.", 404);
      return { referenceCode: res.rows[0].email || res.rows[0].full_name, label: res.rows[0].full_name };
    }

    if (type === "quote") {
      const res = await client.query<{ reference_code: string; service_type: string }>(
        `UPDATE public.quote_requests
         SET deleted_at = NOW(), deleted_by = $2, deleted_by_name = $3
         WHERE id = $1 AND deleted_at IS NULL
         RETURNING reference_code, service_type`,
        [id, actor.id, actor.fullName]
      );
      if (!res.rows[0]) throw new AppError("Quote request not found.", 404);
      return { referenceCode: res.rows[0].reference_code, label: `${res.rows[0].reference_code} — ${res.rows[0].service_type}` };
    }

    if (type === "booking") {
      const res = await client.query<{ reference_code: string; service_type: string }>(
        `UPDATE public.bookings
         SET deleted_at = NOW(), deleted_by = $2, deleted_by_name = $3
         WHERE id = $1 AND deleted_at IS NULL
         RETURNING reference_code, service_type`,
        [id, actor.id, actor.fullName]
      );
      if (!res.rows[0]) throw new AppError("Booking not found.", 404);
      return { referenceCode: res.rows[0].reference_code, label: `${res.rows[0].reference_code} — ${res.rows[0].service_type}` };
    }

    if (type === "conversation") {
      const res = await client.query<{ reference_code: string | null; subject: string | null }>(
        `UPDATE public.conversations
         SET deleted_at = NOW(), deleted_by = $2, deleted_by_name = $3
         WHERE id = $1 AND deleted_at IS NULL
         RETURNING reference_code, subject`,
        [id, actor.id, actor.fullName]
      );
      if (!res.rows[0]) throw new AppError("Conversation not found.", 404);
      const ref = res.rows[0].reference_code || res.rows[0].subject || "Conversation";
      return { referenceCode: ref, label: res.rows[0].subject || ref };
    }

    const res = await client.query<{ title: string }>(
      `UPDATE public.notifications
       SET deleted_at = NOW(), deleted_by = $2, deleted_by_name = $3
       WHERE id = $1 AND deleted_at IS NULL
       RETURNING title`,
      [id, actor.id, actor.fullName]
    );
    if (!res.rows[0]) throw new AppError("Notification not found.", 404);
    return { referenceCode: res.rows[0].title, label: res.rows[0].title };
  });

  await recordAuditLog({
    adminId: actor.id,
    actorEmail: actor.email,
    action: `${type}_moved_to_trash`,
    resourceType: meta.resourceType,
    resourceId: id,
    resourceReference: result.referenceCode,
    details: { label: result.label, deletedBy: actor.fullName },
    ipAddress: req.ip,
    userAgent: req.get("user-agent"),
  });

  return result;
}

export async function listTrash(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const typeFilter = typeof req.query.type === "string" ? req.query.type.trim() : "";

    const [quotes, bookings, customers, conversations, notifications, admins] = await Promise.all([
      !typeFilter || typeFilter === "quote"
        ? query<{
            id: string;
            reference_code: string;
            service_type: string;
            customer_name: string;
            deleted_at: Date;
            deleted_by_name: string | null;
          }>(
            `SELECT q.id, q.reference_code, q.service_type, c.full_name AS customer_name, q.deleted_at, q.deleted_by_name
             FROM public.quote_requests q
             LEFT JOIN public.customers c ON c.id = q.customer_id
             WHERE q.deleted_at IS NOT NULL
             ORDER BY q.deleted_at DESC`
          )
        : Promise.resolve({ rows: [] }),
      !typeFilter || typeFilter === "booking"
        ? query<{
            id: string;
            reference_code: string;
            service_type: string;
            customer_name: string;
            deleted_at: Date;
            deleted_by_name: string | null;
          }>(
            `SELECT b.id, b.reference_code, b.service_type, c.full_name AS customer_name, b.deleted_at, b.deleted_by_name
             FROM public.bookings b
             LEFT JOIN public.customers c ON c.id = b.customer_id
             WHERE b.deleted_at IS NOT NULL
             ORDER BY b.deleted_at DESC`
          )
        : Promise.resolve({ rows: [] }),
      !typeFilter || typeFilter === "customer"
        ? query<{
            id: string;
            full_name: string;
            email: string | null;
            postcode: string | null;
            deleted_at: Date;
            deleted_by_name: string | null;
          }>(
            `SELECT id, full_name, email, postcode, deleted_at, deleted_by_name
             FROM public.customers
             WHERE deleted_at IS NOT NULL
             ORDER BY deleted_at DESC`
          )
        : Promise.resolve({ rows: [] }),
      !typeFilter || typeFilter === "conversation"
        ? query<{
            id: string;
            reference_code: string | null;
            subject: string | null;
            channel: string;
            customer_name: string | null;
            deleted_at: Date;
            deleted_by_name: string | null;
          }>(
            `SELECT conv.id, conv.reference_code, conv.subject, conv.channel, c.full_name AS customer_name, conv.deleted_at, conv.deleted_by_name
             FROM public.conversations conv
             LEFT JOIN public.customers c ON c.id = conv.customer_id
             WHERE conv.deleted_at IS NOT NULL
             ORDER BY conv.deleted_at DESC`
          )
        : Promise.resolve({ rows: [] }),
      !typeFilter || typeFilter === "notification"
        ? query<{
            id: string;
            title: string;
            body: string;
            deleted_at: Date;
            deleted_by_name: string | null;
          }>(
            `SELECT id, title, body, deleted_at, deleted_by_name
             FROM public.notifications
             WHERE deleted_at IS NOT NULL
             ORDER BY deleted_at DESC`
          )
        : Promise.resolve({ rows: [] }),
      (!typeFilter || typeFilter === "administrator") && req.admin?.isMainAdmin
        ? query<{
            id: string;
            full_name: string;
            email: string;
            role_name: string;
            deleted_at: Date;
            deleted_by_name: string | null;
          }>(
            `SELECT id, full_name, email, role_name, deleted_at, deleted_by_name
             FROM public.administrators
             WHERE deleted_at IS NOT NULL
             ORDER BY deleted_at DESC`
          )
        : Promise.resolve({ rows: [] }),
    ]);

    const items = [
      ...quotes.rows.map((r) => ({
        id: r.id,
        recordType: "quote" as const,
        referenceCode: r.reference_code,
        title: `${r.reference_code} — ${r.customer_name || "Customer"}`,
        subtitle: r.service_type,
        deletedAt: r.deleted_at,
        deletedByName: r.deleted_by_name,
      })),
      ...bookings.rows.map((r) => ({
        id: r.id,
        recordType: "booking" as const,
        referenceCode: r.reference_code,
        title: `${r.reference_code} — ${r.customer_name || "Customer"}`,
        subtitle: r.service_type,
        deletedAt: r.deleted_at,
        deletedByName: r.deleted_by_name,
      })),
      ...customers.rows.map((r) => ({
        id: r.id,
        recordType: "customer" as const,
        referenceCode: r.email || r.full_name,
        title: r.full_name,
        subtitle: [r.email, r.postcode].filter(Boolean).join(" • ") || "Customer record",
        deletedAt: r.deleted_at,
        deletedByName: r.deleted_by_name,
      })),
      ...conversations.rows.map((r) => ({
        id: r.id,
        recordType: "conversation" as const,
        referenceCode: r.reference_code || r.channel,
        title: r.subject || `${r.customer_name || "Customer"} (${r.channel})`,
        subtitle: r.customer_name || r.channel,
        deletedAt: r.deleted_at,
        deletedByName: r.deleted_by_name,
      })),
      ...notifications.rows.map((r) => ({
        id: r.id,
        recordType: "notification" as const,
        referenceCode: r.title,
        title: r.title,
        subtitle: r.body,
        deletedAt: r.deleted_at,
        deletedByName: r.deleted_by_name,
      })),
      ...admins.rows.map((r) => ({
        id: r.id,
        recordType: "administrator" as const,
        referenceCode: r.email,
        title: r.full_name,
        subtitle: `${r.email} • ${r.role_name}`,
        deletedAt: r.deleted_at,
        deletedByName: r.deleted_by_name,
      })),
    ].sort((a, b) => new Date(b.deletedAt).getTime() - new Date(a.deletedAt).getTime());

    res.json({ success: true, items });
  } catch (err) {
    next(err);
  }
}

export async function restoreFromTrash(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const type = parseTrashType(String(req.params.type));
    const id = String(req.params.id);
    const actor = req.admin!;
    const meta = TYPE_META[type];

    if (type === "administrator" && !actor.isMainAdmin) {
      throw new AppError("Only the Main Administrator can restore administrator accounts.", 403);
    }

    let ref = id;
    if (type === "customer") {
      const r = await query<{ full_name: string; email: string | null }>(
        `UPDATE public.customers
         SET deleted_at = NULL, deleted_by = NULL, deleted_by_name = NULL, is_archived = FALSE
         WHERE id = $1 AND deleted_at IS NOT NULL
         RETURNING full_name, email`,
        [id]
      );
      if (!r.rows[0]) throw new AppError("Record not found in Trash.", 404);
      ref = r.rows[0].email || r.rows[0].full_name;
    } else if (type === "administrator") {
      const r = await query<{ email: string }>(
        `UPDATE public.administrators
         SET deleted_at = NULL, deleted_by = NULL, deleted_by_name = NULL, is_active = TRUE
         WHERE id = $1 AND deleted_at IS NOT NULL
         RETURNING email`,
        [id]
      );
      if (!r.rows[0]) throw new AppError("Administrator not found in Trash.", 404);
      ref = r.rows[0].email;
    } else {
      const refCol = type === "notification" ? "title" : "reference_code";
      const r = await query<{ ref_val: string | null }>(
        `UPDATE ${meta.table}
         SET deleted_at = NULL, deleted_by = NULL, deleted_by_name = NULL
         WHERE id = $1 AND deleted_at IS NOT NULL
         RETURNING ${refCol} AS ref_val`,
        [id]
      );
      if (!r.rows[0]) throw new AppError("Record not found in Trash.", 404);
      ref = r.rows[0].ref_val || id;
    }

    await recordAuditLog({
      adminId: actor.id,
      actorEmail: actor.email,
      action: `${type}_restored_from_trash`,
      resourceType: meta.resourceType,
      resourceId: id,
      resourceReference: ref,
      details: { restoredBy: actor.fullName },
      ipAddress: req.ip,
      userAgent: req.get("user-agent"),
    });

    res.json({ success: true, message: "Record restored successfully." });
  } catch (err) {
    next(err);
  }
}

export async function permanentlyDeleteFromTrash(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const type = parseTrashType(String(req.params.type));
    const id = String(req.params.id);
    const actor = req.admin!;
    const meta = TYPE_META[type];

    if (type === "administrator" && !actor.isMainAdmin) {
      throw new AppError("Only the Main Administrator can permanently delete administrator accounts.", 403);
    }

    const ref = await withTransaction(async (client) => {
      if (type === "administrator") {
        const check = await client.query<{ is_main_admin: boolean; email: string }>(
          `SELECT is_main_admin, email FROM public.administrators WHERE id = $1 AND deleted_at IS NOT NULL`,
          [id]
        );
        if (!check.rows[0]) throw new AppError("Administrator not found in Trash.", 404);
        if (check.rows[0].is_main_admin) {
          throw new AppError("The Main Administrator account cannot be deleted.", 403);
        }
        await client.query(`DELETE FROM public.administrators WHERE id = $1 AND deleted_at IS NOT NULL`, [id]);
        return check.rows[0].email;
      }

      if (type === "customer") {
        const check = await client.query<{ full_name: string; email: string | null }>(
          `SELECT full_name, email FROM public.customers WHERE id = $1 AND deleted_at IS NOT NULL`,
          [id]
        );
        if (!check.rows[0]) throw new AppError("Customer not found in Trash.", 404);
        await client.query(`DELETE FROM public.customers WHERE id = $1 AND deleted_at IS NOT NULL`, [id]);
        return check.rows[0].email || check.rows[0].full_name;
      }

      const refCol = type === "notification" ? "title" : "reference_code";
      const del = await client.query<{ ref_val: string | null }>(
        `DELETE FROM ${meta.table} WHERE id = $1 AND deleted_at IS NOT NULL RETURNING ${refCol} AS ref_val`,
        [id]
      );
      if (!del.rows[0]) throw new AppError("Record not found in Trash.", 404);
      return del.rows[0].ref_val || id;
    });

    await recordAuditLog({
      adminId: actor.id,
      actorEmail: actor.email,
      action: `${type}_permanently_deleted`,
      resourceType: meta.resourceType,
      resourceId: id,
      resourceReference: ref,
      details: { permanentlyDeletedBy: actor.fullName },
      ipAddress: req.ip,
      userAgent: req.get("user-agent"),
    });

    res.json({ success: true, message: "Record permanently deleted." });
  } catch (err) {
    next(err);
  }
}
