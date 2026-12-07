import { NextFunction, Request, Response } from "express";
import { z } from "zod";
import { query } from "../config/database";
import { AppError } from "../middleware/errorHandler";
import { recordAuditLog } from "../services/auditService";

const templateSchema = z.object({
  category: z.string().trim().min(2).max(60),
  name: z.string().trim().min(2).max(120),
  subjectTemplate: z.string().trim().max(240).nullable().optional(),
  bodyTemplate: z.string().trim().min(5).max(5000),
  isActive: z.boolean().default(true),
  sortOrder: z.coerce.number().int().default(10),
});

export async function listMessageTemplates(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const includeInactive = req.query.includeInactive === "true";
    const resRows = await query(
      `SELECT id, category, name, subject_template, body_template, is_active, sort_order, updated_at
       FROM public.message_templates
       ${includeInactive ? "" : "WHERE is_active = TRUE"}
       ORDER BY sort_order ASC, created_at ASC`
    );
    res.json({ success: true, templates: resRows.rows });
  } catch (err) {
    next(err);
  }
}

export async function createMessageTemplate(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const parsed = templateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ success: false, message: "Invalid message template payload." });
      return;
    }
    const d = parsed.data;
    const actor = req.admin!;
    const inserted = await query(
      `INSERT INTO public.message_templates (
        category, name, subject_template, body_template, is_active, sort_order, created_by, updated_by
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $7)
      RETURNING *`,
      [d.category, d.name, d.subjectTemplate || null, d.bodyTemplate, d.isActive, d.sortOrder, actor.id]
    );

    await recordAuditLog({
      adminId: actor.id,
      actorEmail: actor.email,
      action: "message_template_created",
      resourceType: "message_template",
      resourceId: inserted.rows[0].id,
      resourceReference: d.name,
      ipAddress: req.ip,
    });

    res.status(201).json({ success: true, template: inserted.rows[0] });
  } catch (err) {
    next(err);
  }
}

export async function updateMessageTemplate(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const id = String(req.params.id);
    const parsed = templateSchema.partial().safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ success: false, message: "Invalid template update payload." });
      return;
    }
    const d = parsed.data;
    const actor = req.admin!;
    const updated = await query(
      `UPDATE public.message_templates
       SET category = COALESCE($2, category),
           name = COALESCE($3, name),
           subject_template = CASE WHEN $4::text IS NOT NULL THEN NULLIF($4, '') ELSE subject_template END,
           body_template = COALESCE($5, body_template),
           is_active = COALESCE($6, is_active),
           sort_order = COALESCE($7, sort_order),
           updated_by = $8,
           updated_at = NOW()
       WHERE id = $1
       RETURNING *`,
      [
        id,
        d.category ?? null,
        d.name ?? null,
        d.subjectTemplate === undefined ? null : (d.subjectTemplate ?? ""),
        d.bodyTemplate ?? null,
        d.isActive ?? null,
        d.sortOrder ?? null,
        actor.id,
      ]
    );
    if (!updated.rows[0]) throw new AppError("Message template not found.", 404);

    await recordAuditLog({
      adminId: actor.id,
      actorEmail: actor.email,
      action: "message_template_updated",
      resourceType: "message_template",
      resourceId: id,
      resourceReference: updated.rows[0].name,
      ipAddress: req.ip,
    });

    res.json({ success: true, template: updated.rows[0] });
  } catch (err) {
    next(err);
  }
}

export async function deleteMessageTemplate(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const id = String(req.params.id);
    const del = await query<{ name: string }>(
      `DELETE FROM public.message_templates WHERE id = $1 RETURNING name`,
      [id]
    );
    if (!del.rows[0]) throw new AppError("Message template not found.", 404);

    await recordAuditLog({
      adminId: req.admin!.id,
      actorEmail: req.admin!.email,
      action: "message_template_deleted",
      resourceType: "message_template",
      resourceId: id,
      resourceReference: del.rows[0].name,
      ipAddress: req.ip,
    });

    res.json({ success: true, message: "Message template deleted." });
  } catch (err) {
    next(err);
  }
}
