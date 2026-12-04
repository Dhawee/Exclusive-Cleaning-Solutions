import { NextFunction, Request, Response } from "express";
import { z } from "zod";
import { query } from "../config/database";
import { AppError } from "../middleware/errorHandler";
import { recordAuditLog } from "../services/auditService";
import { recordRequestHandler } from "../services/handlerService";

const statusSchema = z.object({
  recordType: z.enum(["quote", "booking", "message", "service"]),
  code: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9_]+$/, "Code must use lowercase letters, numbers, or underscores")
    .max(50),
  label: z.string().trim().min(1).max(60),
  colorHex: z.string().regex(/^#[0-9a-fA-F]{6}$/).default("#28ABE3"),
  badgeBg: z.string().regex(/^#[0-9a-fA-F]{6}$/).default("#EFF6FF"),
  badgeText: z.string().regex(/^#[0-9a-fA-F]{6}$/).default("#1D4ED8"),
  description: z.string().max(240).optional(),
  sortOrder: z.coerce.number().int().min(0).max(500).default(50),
  isActive: z.boolean().default(true),
});

export async function listStatuses(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const recordType = typeof req.query.recordType === "string" ? req.query.recordType : null;
    const includeInactive = req.query.includeInactive === "true";

    const conditions: string[] = [];
    const params: unknown[] = [];
    if (recordType) {
      params.push(recordType);
      conditions.push(`record_type = $${params.length}`);
    }
    if (!includeInactive) {
      conditions.push(`is_active = TRUE`);
    }

    const whereClause = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";
    const result = await query(
      `SELECT * FROM public.request_statuses ${whereClause} ORDER BY record_type ASC, sort_order ASC, label ASC`,
      params
    );

    res.json({ success: true, statuses: result.rows });
  } catch (err) {
    next(err);
  }
}

export async function createCustomStatus(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const parsed = statusSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: parsed.error.issues[0]?.message || "Invalid status definition.",
      });
      return;
    }

    const d = parsed.data;
    const actor = req.admin!;

    const dup = await query(
      `SELECT id FROM public.request_statuses WHERE record_type = $1 AND code = $2`,
      [d.recordType, d.code]
    );
    if (dup.rows.length > 0) {
      throw new AppError(`Status code '${d.code}' already exists for ${d.recordType}.`, 409);
    }

    const inserted = await query(
      `INSERT INTO public.request_statuses (
        record_type, code, label, color_hex, badge_bg, badge_text, description,
        is_system, is_active, sort_order, created_by
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, FALSE, $8, $9, $10)
      RETURNING *`,
      [
        d.recordType,
        d.code,
        d.label,
        d.colorHex,
        d.badgeBg,
        d.badgeText,
        d.description || null,
        d.isActive,
        d.sortOrder,
        actor.id,
      ]
    );

    await recordAuditLog({
      adminId: actor.id,
      actorEmail: actor.email,
      action: "custom_status_created",
      resourceType: "request_status",
      resourceId: inserted.rows[0].id,
      details: d,
      ipAddress: req.ip,
    });

    res.status(201).json({ success: true, status: inserted.rows[0] });
  } catch (err) {
    next(err);
  }
}

export async function updateCustomStatus(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const id = String(req.params.id);
    const parsed = statusSchema.partial().omit({ recordType: true, code: true }).safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ success: false, message: "Invalid status update." });
      return;
    }

    const existing = await query<{ id: string; is_system: boolean; is_active: boolean }>(
      `SELECT id, is_system, is_active FROM public.request_statuses WHERE id = $1`,
      [id]
    );
    if (!existing.rows[0]) throw new AppError("Status not found.", 404);

    if (existing.rows[0].is_system && parsed.data.isActive === false) {
      throw new AppError("System-critical default statuses cannot be deactivated.", 400, "SYSTEM_STATUS_PROTECTED");
    }

    const d = parsed.data;
    const updated = await query(
      `UPDATE public.request_statuses
       SET label = COALESCE($2, label),
           color_hex = COALESCE($3, color_hex),
           badge_bg = COALESCE($4, badge_bg),
           badge_text = COALESCE($5, badge_text),
           description = COALESCE($6, description),
           sort_order = COALESCE($7, sort_order),
           is_active = COALESCE($8, is_active)
       WHERE id = $1
       RETURNING *`,
      [
        id,
        d.label ?? null,
        d.colorHex ?? null,
        d.badgeBg ?? null,
        d.badgeText ?? null,
        d.description ?? null,
        d.sortOrder ?? null,
        d.isActive ?? null,
      ]
    );

    await recordAuditLog({
      adminId: req.admin!.id,
      actorEmail: req.admin!.email,
      action: "custom_status_updated",
      resourceType: "request_status",
      resourceId: id,
      details: d,
      ipAddress: req.ip,
    });

    res.json({ success: true, status: updated.rows[0] });
  } catch (err) {
    next(err);
  }
}

export async function createInternalNote(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const schema = z.object({
      recordType: z.enum(["customer", "quote", "booking", "conversation"]),
      recordId: z.string().uuid(),
      customerId: z.string().uuid().optional().nullable(),
      noteText: z.string().trim().min(1).max(3000),
      isFollowUp: z.boolean().default(false),
      followUpDueAt: z.string().optional().nullable(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ success: false, message: "Invalid internal note payload." });
      return;
    }

    const d = parsed.data;
    const actor = req.admin!;

    const inserted = await query(
      `INSERT INTO public.internal_notes (
        record_type, record_id, customer_id, author_admin_id, author_name_snapshot, note_text, is_follow_up, follow_up_due_at
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8::timestamptz)
      RETURNING *`,
      [
        d.recordType,
        d.recordId,
        d.customerId || null,
        actor.id,
        actor.fullName,
        d.noteText,
        d.isFollowUp,
        d.followUpDueAt || null,
      ]
    );

    if (d.recordType === "quote" || d.recordType === "booking" || d.recordType === "conversation") {
      await recordRequestHandler({
        recordType: d.recordType,
        recordId: d.recordId,
        adminId: actor.id,
        adminName: actor.fullName,
        actionSummary: "Added internal note",
      });
    }

    await recordAuditLog({
      adminId: actor.id,
      actorEmail: actor.email,
      action: "internal_note_added",
      resourceType: d.recordType,
      resourceId: d.recordId,
      details: { isFollowUp: d.isFollowUp },
      ipAddress: req.ip,
    });

    res.status(201).json({
      success: true,
      note: { ...inserted.rows[0], author_name: actor.fullName },
    });
  } catch (err) {
    next(err);
  }
}

export async function listDueFollowUpReminders(_req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const dueRes = await query(
      `SELECT n.id, n.record_type, n.record_id, n.customer_id, n.note_text,
              n.follow_up_due_at, n.created_at,
              COALESCE(a.full_name, n.author_name_snapshot) AS author_name,
              c.full_name AS customer_name,
              COALESCE(q.reference_code, b.reference_code, conv.reference_code) AS record_reference
       FROM public.internal_notes n
       LEFT JOIN public.administrators a ON a.id = n.author_admin_id
       LEFT JOIN public.customers c ON c.id = n.customer_id
       LEFT JOIN public.quote_requests q ON n.record_type = 'quote' AND n.record_id = q.id AND q.deleted_at IS NULL
       LEFT JOIN public.bookings b ON n.record_type = 'booking' AND n.record_id = b.id AND b.deleted_at IS NULL
       LEFT JOIN public.conversations conv ON n.record_type = 'conversation' AND n.record_id = conv.id AND conv.deleted_at IS NULL
       WHERE n.is_follow_up = TRUE
         AND n.follow_up_completed_at IS NULL
         AND n.follow_up_due_at IS NOT NULL
         AND n.follow_up_due_at <= NOW()
       ORDER BY n.follow_up_due_at ASC
       LIMIT 50`
    );

    res.json({ success: true, reminders: dueRes.rows });
  } catch (err) {
    next(err);
  }
}

export async function completeFollowUpNote(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const id = String(req.params.id);
    const updated = await query(
      `UPDATE public.internal_notes SET follow_up_completed_at = NOW() WHERE id = $1 RETURNING *`,
      [id]
    );
    if (!updated.rows[0]) throw new AppError("Note not found.", 404);
    res.json({ success: true, note: updated.rows[0] });
  } catch (err) {
    next(err);
  }
}
