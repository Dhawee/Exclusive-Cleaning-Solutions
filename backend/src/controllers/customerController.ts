import { NextFunction, Request, Response } from "express";
import { z } from "zod";
import { query } from "../config/database";
import { AppError } from "../middleware/errorHandler";
import { recordAuditLog } from "../services/auditService";
import { upsertCustomer } from "../services/customerService";
import { softDeleteByType } from "./trashController";

const createCustomerSchema = z.object({
  fullName: z.string().trim().min(2).max(100),
  email: z.string().trim().email().optional().or(z.literal("")),
  phone: z.string().trim().max(25).optional(),
  whatsappNumber: z.string().trim().max(25).optional(),
  postcode: z.string().trim().max(16).optional(),
  addressLine: z.string().trim().max(250).optional(),
  propertyType: z.string().trim().max(80).optional(),
  propertySize: z.string().trim().max(120).optional(),
  marketingConsent: z.boolean().optional(),
  whatsappOptIn: z.boolean().optional(),
});

export function buildCustomerFilterQuery(queryParams: Record<string, unknown>) {
  const search = typeof queryParams.search === "string" ? queryParams.search.trim() : "";
  const includeArchived = queryParams.includeArchived === "true";
  const sortBy = typeof queryParams.sortBy === "string" ? queryParams.sortBy : "created_at";
  const sortOrder = queryParams.sortOrder === "asc" ? "ASC" : "DESC";

  const conditions: string[] = ["c.deleted_at IS NULL"];
  const params: unknown[] = [];

  if (!includeArchived) {
    conditions.push(`c.is_archived = FALSE`);
  }
  if (search) {
    params.push(`%${search}%`);
    conditions.push(
      `(c.full_name ILIKE $${params.length} OR c.email ILIKE $${params.length} OR c.phone ILIKE $${params.length} OR c.postcode ILIKE $${params.length})`
    );
  }

  const allowedSortCols: Record<string, string> = {
    created_at: "c.created_at",
    full_name: "c.full_name",
    email: "c.email",
    postcode: "c.postcode",
  };
  const orderCol = allowedSortCols[sortBy] || "c.created_at";
  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";

  return { whereClause, params, orderBy: `${orderCol} ${sortOrder}` };
}

export async function listCustomers(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { whereClause, params, orderBy } = buildCustomerFilterQuery(req.query);
    const limit = Math.min(Number(req.query.limit || 50), 250);
    params.push(limit);

    const result = await query(
      `SELECT c.*,
              COALESCE(qc.cnt, 0)::int AS quotes_count,
              COALESCE(bc.cnt, 0)::int AS bookings_count,
              COALESCE(cc.cnt, 0)::int AS conversations_count,
              COALESCE(clc.cnt, 0)::int AS calls_count
       FROM public.customers c
       LEFT JOIN (SELECT customer_id, COUNT(*) AS cnt FROM public.quote_requests WHERE deleted_at IS NULL GROUP BY customer_id) qc ON qc.customer_id = c.id
       LEFT JOIN (SELECT customer_id, COUNT(*) AS cnt FROM public.bookings WHERE deleted_at IS NULL GROUP BY customer_id) bc ON bc.customer_id = c.id
       LEFT JOIN (SELECT customer_id, COUNT(*) AS cnt FROM public.conversations WHERE deleted_at IS NULL GROUP BY customer_id) cc ON cc.customer_id = c.id
       LEFT JOIN (SELECT customer_id, COUNT(*) AS cnt FROM public.call_logs GROUP BY customer_id) clc ON clc.customer_id = c.id
       ${whereClause}
       ORDER BY ${orderBy}
       LIMIT $${params.length}`,
      params
    );

    res.json({ success: true, customers: result.rows });
  } catch (err) {
    next(err);
  }
}

export async function getCustomerDetail(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const id = String(req.params.id);
    const custRes = await query(`SELECT * FROM public.customers WHERE id = $1 AND deleted_at IS NULL`, [id]);
    if (custRes.rows.length === 0) throw new AppError("Customer not found.", 404);

    const [quotes, bookings, conversations, calls, notes] = await Promise.all([
      query(`SELECT * FROM public.quote_requests WHERE customer_id = $1 AND deleted_at IS NULL ORDER BY created_at DESC`, [id]),
      query(`SELECT * FROM public.bookings WHERE customer_id = $1 AND deleted_at IS NULL ORDER BY scheduled_date DESC, start_time DESC`, [id]),
      query(`SELECT * FROM public.conversations WHERE customer_id = $1 AND deleted_at IS NULL ORDER BY last_message_at DESC`, [id]),
      query(
        `SELECT cl.*, a.full_name AS admin_name FROM public.call_logs cl
         LEFT JOIN public.administrators a ON a.id = cl.admin_id
         WHERE cl.customer_id = $1 ORDER BY cl.started_at DESC`,
        [id]
      ),
      query(
        `SELECT n.*, a.full_name AS author_name FROM public.internal_notes n
         LEFT JOIN public.administrators a ON a.id = n.author_admin_id
         WHERE n.customer_id = $1 ORDER BY n.created_at DESC`,
        [id]
      ),
    ]);

    res.json({
      success: true,
      customer: custRes.rows[0],
      quotes: quotes.rows,
      bookings: bookings.rows,
      conversations: conversations.rows,
      calls: calls.rows,
      internalNotes: notes.rows,
    });
  } catch (err) {
    next(err);
  }
}

export async function createCustomer(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const parsed = createCustomerSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ success: false, message: "Invalid customer details." });
      return;
    }

    const actor = req.admin!;
    const customer = await upsertCustomer({
      ...parsed.data,
      email: parsed.data.email || null,
      source: "admin_created",
      createdByAdminId: actor.id,
    });

    await recordAuditLog({
      adminId: actor.id,
      actorEmail: actor.email,
      action: "customer_created",
      resourceType: "customer",
      resourceId: customer.id,
      ipAddress: req.ip,
    });

    res.status(201).json({ success: true, customer });
  } catch (err) {
    next(err);
  }
}

export async function updateCustomer(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const id = String(req.params.id);
    const parsed = createCustomerSchema.partial().extend({ isArchived: z.boolean().optional() }).safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ success: false, message: "Invalid customer update fields." });
      return;
    }

    const d = parsed.data;
    const updated = await query(
      `UPDATE public.customers
       SET full_name = COALESCE($2, full_name),
           email = CASE WHEN $3::text IS NOT NULL THEN NULLIF(LOWER($3), '') ELSE email END,
           phone = COALESCE($4, phone),
           whatsapp_number = COALESCE($5, whatsapp_number),
           postcode = COALESCE($6, postcode),
           address_line = COALESCE($7, address_line),
           property_type = COALESCE($8, property_type),
           property_size = COALESCE($9, property_size),
           marketing_consent = COALESCE($10, marketing_consent),
           whatsapp_opt_in = COALESCE($11, whatsapp_opt_in),
           is_archived = COALESCE($12, is_archived)
       WHERE id = $1
       RETURNING *`,
      [
        id,
        d.fullName ?? null,
        d.email ?? null,
        d.phone ?? null,
        d.whatsappNumber ?? null,
        d.postcode ?? null,
        d.addressLine ?? null,
        d.propertyType ?? null,
        d.propertySize ?? null,
        d.marketingConsent ?? null,
        d.whatsappOptIn ?? null,
        d.isArchived ?? null,
      ]
    );

    if (updated.rows.length === 0) throw new AppError("Customer not found.", 404);

    await recordAuditLog({
      adminId: req.admin!.id,
      actorEmail: req.admin!.email,
      action: "customer_updated",
      resourceType: "customer",
      resourceId: id,
      details: d as Record<string, unknown>,
      ipAddress: req.ip,
    });

    res.json({ success: true, customer: updated.rows[0] });
  } catch (err) {
    next(err);
  }
}

export async function archiveCustomer(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const id = String(req.params.id);
    const deleted = await softDeleteByType("customer", id, req);
    res.json({ success: true, message: `Customer ${deleted.label} moved to Trash.` });
  } catch (err) {
    next(err);
  }
}
