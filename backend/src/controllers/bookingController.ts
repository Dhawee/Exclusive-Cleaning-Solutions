import { NextFunction, Request, Response } from "express";
import { z } from "zod";
import { query, withTransaction } from "../config/database";
import { AppError } from "../middleware/errorHandler";
import { recordAuditLog } from "../services/auditService";
import { upsertCustomer } from "../services/customerService";
import { sendBookingConfirmationEmail, sendTransactionalEmail } from "../services/emailService";
import { broadcastAdminEvent, createNotification } from "../services/notificationService";
import { recordStatusHistory, updateEntityStatus } from "../services/statusService";
import { getRequestHandlers, recordRequestHandler } from "../services/handlerService";
import { allocateSerialReference } from "../utils/references";
import { softDeleteByType } from "./trashController";

const adminCreateBookingSchema = z.object({
  customerId: z.string().uuid().optional(),
  fullName: z.string().trim().min(2).max(100).optional(),
  email: z.string().trim().email().optional(),
  phone: z.string().trim().min(7).max(25).optional(),
  quoteRequestId: z.string().uuid().optional(),
  serviceType: z.string().trim().min(1).max(120),
  propertyType: z.string().trim().max(80).optional(),
  propertyAddress: z.string().trim().max(250).optional(),
  postcode: z.string().trim().min(2).max(16),
  scheduledDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  startTime: z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/),
  endTime: z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/),
  frequency: z.string().trim().optional(),
  priceGbp: z.coerce.number().nonnegative().optional(),
  status: z.string().default("pending_confirmation"),
  customerNotes: z.string().trim().max(1500).optional(),
  bypassAvailability: z.boolean().default(false),
  notifyCustomer: z.boolean().default(true),
});

export function buildBookingFilterQuery(queryParams: Record<string, unknown>) {
  const search = typeof queryParams.search === "string" ? queryParams.search.trim() : "";
  const status = typeof queryParams.status === "string" ? queryParams.status.trim() : "";
  const serviceJobStatus =
    typeof queryParams.serviceJobStatus === "string" ? queryParams.serviceJobStatus.trim() : "";
  const assignedAdminId =
    typeof queryParams.assignedAdminId === "string" ? queryParams.assignedAdminId.trim() : "";
  const from = typeof queryParams.from === "string" ? queryParams.from.trim() : "";
  const to = typeof queryParams.to === "string" ? queryParams.to.trim() : "";
  const sortBy = typeof queryParams.sortBy === "string" ? queryParams.sortBy : "scheduled_date";
  const sortOrder = queryParams.sortOrder === "asc" ? "ASC" : "DESC";

  const view = typeof queryParams.view === "string" ? queryParams.view.trim() : "";

  const conditions: string[] = ["b.deleted_at IS NULL"];
  const params: unknown[] = [];

  if (view === "active") {
    conditions.push(`b.status NOT IN ('completed', 'cancelled') AND b.service_job_status <> 'completed'`);
  } else if (view === "completed") {
    conditions.push(`(b.status = 'completed' OR b.service_job_status = 'completed')`);
  }

  if (search) {
    params.push(`%${search}%`);
    conditions.push(
      `(c.full_name ILIKE $${params.length} OR c.email ILIKE $${params.length} OR c.phone ILIKE $${params.length} OR b.reference_code ILIKE $${params.length} OR COALESCE(b.quote_reference, '') ILIKE $${params.length} OR b.postcode ILIKE $${params.length} OR b.service_type ILIKE $${params.length})`
    );
  }
  if (status) {
    params.push(status.split(",").map((s) => s.trim()).filter(Boolean));
    conditions.push(`b.status = ANY($${params.length}::text[])`);
  }
  if (serviceJobStatus) {
    params.push(serviceJobStatus.split(",").map((s) => s.trim()).filter(Boolean));
    conditions.push(`b.service_job_status = ANY($${params.length}::text[])`);
  }
  if (assignedAdminId) {
    if (assignedAdminId === "unassigned") {
      conditions.push(`b.assigned_admin_id IS NULL`);
    } else {
      params.push(assignedAdminId);
      conditions.push(`b.assigned_admin_id = $${params.length}`);
    }
  }
  if (from) {
    params.push(from);
    conditions.push(`b.scheduled_date >= $${params.length}::date`);
  }
  if (to) {
    params.push(to);
    conditions.push(`b.scheduled_date <= $${params.length}::date`);
  }

  const allowedSortCols: Record<string, string> = {
    scheduled_date: "b.scheduled_date",
    created_at: "b.created_at",
    updated_at: "b.updated_at",
    status: "b.status",
    customer_name: "c.full_name",
  };
  const orderCol = allowedSortCols[sortBy] || "b.scheduled_date";
  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";

  return { whereClause, params, orderBy: `${orderCol} ${sortOrder}, b.start_time ASC` };
}

export async function listBookings(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { whereClause, params, orderBy } = buildBookingFilterQuery(req.query);
    const limit = Math.min(Number(req.query.limit || 100), 500);
    params.push(limit);

    const result = await query(
      `SELECT b.*,
              COALESCE(b.quote_reference, q.reference_code) AS quote_reference,
              c.full_name AS customer_name, c.email AS customer_email, c.phone AS customer_phone,
              a.full_name AS assigned_admin_name,
              rs.label AS status_label, rs.badge_bg AS status_bg, rs.badge_text AS status_text,
              srs.label AS service_status_label
       FROM public.bookings b
       INNER JOIN public.customers c ON c.id = b.customer_id
       LEFT JOIN public.quote_requests q ON q.id = b.quote_request_id
       LEFT JOIN public.administrators a ON a.id = b.assigned_admin_id
       LEFT JOIN public.request_statuses rs ON rs.record_type = 'booking' AND rs.code = b.status
       LEFT JOIN public.request_statuses srs ON srs.record_type = 'service' AND srs.code = b.service_job_status
       ${whereClause}
       ORDER BY ${orderBy}
       LIMIT $${params.length}`,
      params
    );

    res.json({ success: true, bookings: result.rows });
  } catch (err) {
    next(err);
  }
}

export async function getBookingDetail(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const id = String(req.params.id);
    const bRes = await query(
      `SELECT b.*, c.full_name AS customer_name, c.email AS customer_email, c.phone AS customer_phone,
              a.full_name AS assigned_admin_name
       FROM public.bookings b
       INNER JOIN public.customers c ON c.id = b.customer_id
       LEFT JOIN public.administrators a ON a.id = b.assigned_admin_id
       WHERE b.id = $1 AND b.deleted_at IS NULL`,
      [id]
    );
    if (bRes.rows.length === 0) throw new AppError("Booking not found.", 404);

    const [history, serviceHistory, notes, handlers] = await Promise.all([
      query(
        `SELECT * FROM public.status_history WHERE record_type = 'booking' AND record_id = $1 ORDER BY created_at DESC`,
        [id]
      ),
      query(
        `SELECT * FROM public.status_history WHERE record_type = 'service' AND record_id = $1 ORDER BY created_at DESC`,
        [id]
      ),
      query(
        `SELECT n.*, COALESCE(a.full_name, n.author_name_snapshot) AS author_name FROM public.internal_notes n
         LEFT JOIN public.administrators a ON a.id = n.author_admin_id
         WHERE n.record_type = 'booking' AND n.record_id = $1 ORDER BY n.created_at DESC`,
        [id]
      ),
      getRequestHandlers("booking", id),
    ]);

    res.json({
      success: true,
      booking: bRes.rows[0],
      statusHistory: history.rows,
      serviceStatusHistory: serviceHistory.rows,
      internalNotes: notes.rows,
      handlers,
    });
  } catch (err) {
    next(err);
  }
}

export async function adminCreateBooking(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const parsed = adminCreateBookingSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ success: false, message: "Invalid booking details." });
      return;
    }

    const d = parsed.data;
    const actor = req.admin!;

    const created = await withTransaction(async (client) => {
      const bkRef = await allocateSerialReference("ECS-BK", client);
      let quoteRef: string | null = null;
      if (d.quoteRequestId) {
        const qr = await client.query<{ reference_code: string }>(
          `SELECT reference_code FROM public.quote_requests WHERE id = $1`,
          [d.quoteRequestId]
        );
        quoteRef = qr.rows[0]?.reference_code || null;
      }
      let customer: { id: string; full_name: string; email: string | null };
      if (d.customerId) {
        const cRes = await client.query<{ id: string; full_name: string; email: string | null }>(
          `SELECT id, full_name, email FROM public.customers WHERE id = $1`,
          [d.customerId]
        );
        if (!cRes.rows[0]) throw new AppError("Selected customer does not exist.", 404);
        customer = cRes.rows[0];
      } else {
        if (!d.fullName || !d.email) {
          throw new AppError("Customer name and email are required when not selecting an existing customer.", 400);
        }
        customer = await upsertCustomer(
          {
            fullName: d.fullName,
            email: d.email,
            phone: d.phone || null,
            postcode: d.postcode,
            addressLine: d.propertyAddress || null,
            propertyType: d.propertyType || null,
            source: "admin_created",
            createdByAdminId: actor.id,
          },
          client
        );
      }

      const svcRes = await client.query<{ id: string }>(
        `SELECT id FROM public.cleaning_services WHERE LOWER(title) = LOWER($1) OR slug = $1 LIMIT 1`,
        [d.serviceType]
      );

      const bRes = await client.query(
        `SELECT * FROM public.create_booking_atomic(
          $1, $2, $3, $4, $5, $6, $7, $8, $9::date, $10::time, $11::time, $12, $13, $14, $15, $16, $17
        )`,
        [
          bkRef,
          customer.id,
          d.quoteRequestId || null,
          svcRes.rows[0]?.id || null,
          d.serviceType,
          d.propertyType || null,
          d.propertyAddress || null,
          d.postcode.toUpperCase(),
          d.scheduledDate,
          d.startTime,
          d.endTime,
          d.frequency || "One-Time Cleaning",
          d.priceGbp ?? null,
          d.status,
          d.customerNotes || null,
          actor.id,
          d.bypassAvailability,
        ]
      );
      const booking = bRes.rows[0];
      if (quoteRef) {
        await client.query(`UPDATE public.bookings SET quote_reference = $2 WHERE id = $1`, [booking.id, quoteRef]);
        booking.quote_reference = quoteRef;
      }

      await recordStatusHistory(
        {
          recordType: "booking",
          recordId: booking.id,
          customerId: customer.id,
          previousStatus: null,
          newStatus: d.status,
          changedByAdminId: actor.id,
          changedByLabel: actor.fullName,
          reasonNote: "Booking created by administrator",
        },
        client
      );

      return { customer, booking };
    });

    if (d.notifyCustomer && created.customer.email) {
      await sendBookingConfirmationEmail({
        toCustomerEmail: created.customer.email,
        customerName: created.customer.full_name,
        referenceCode: created.booking.reference_code,
        serviceType: d.serviceType,
        scheduledDate: d.scheduledDate,
        startTime: d.startTime,
        endTime: d.endTime,
        postcode: d.postcode.toUpperCase(),
        statusLabel: d.status,
      });
    }

    await recordAuditLog({
      adminId: actor.id,
      actorEmail: actor.email,
      action: "booking_created_by_admin",
      resourceType: "booking",
      resourceId: created.booking.id,
      resourceReference: created.booking.reference_code,
      details: { referenceCode: created.booking.reference_code, scheduledDate: d.scheduledDate },
      ipAddress: req.ip,
    });

    broadcastAdminEvent("booking_created", { id: created.booking.id });
    res.status(201).json({ success: true, booking: created.booking });
  } catch (err) {
    next(err);
  }
}

export async function rescheduleBooking(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const id = String(req.params.id);
    const schema = z.object({
      scheduledDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      startTime: z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/),
      endTime: z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/),
      reasonNote: z.string().max(500).optional(),
      bypassAvailability: z.boolean().default(false),
      notifyCustomer: z.boolean().default(true),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ success: false, message: "Invalid reschedule payload." });
      return;
    }

    const d = parsed.data;
    const actor = req.admin!;

    const updated = await withTransaction(async (client) => {
      await client.query(`SELECT pg_advisory_xact_lock(hashtext('ecs_booking_' || $1))`, [d.scheduledDate]);

      const existingRes = await client.query<{
        id: string;
        reference_code: string;
        customer_id: string;
        status: string;
        service_type: string;
        postcode: string;
      }>(`SELECT id, reference_code, customer_id, status, service_type, postcode FROM public.bookings WHERE id = $1 FOR UPDATE`, [id]);

      if (!existingRes.rows[0]) throw new AppError("Booking not found.", 404);
      const bk = existingRes.rows[0];

      if (!d.bypassAvailability) {
        const dowRes = await client.query<{ is_working_day: boolean; max_bookings_per_slot: number }>(
          `SELECT is_working_day, max_bookings_per_slot FROM public.availability_weekly_rules
           WHERE day_of_week = EXTRACT(DOW FROM $1::date)::smallint`,
          [d.scheduledDate]
        );
        const rule = dowRes.rows[0];
        if (!rule || !rule.is_working_day) {
          throw new AppError("Selected reschedule date is not a working day.", 409, "BOOKING_UNAVAILABLE");
        }
        const countRes = await client.query<{ cnt: string }>(
          `SELECT COUNT(*)::text AS cnt FROM public.bookings
           WHERE scheduled_date = $1::date AND start_time = $2::time AND id != $3
             AND status NOT IN ('cancelled', 'no_show')`,
          [d.scheduledDate, d.startTime, id]
        );
        if (Number(countRes.rows[0].cnt) >= rule.max_bookings_per_slot) {
          throw new AppError("Target time slot is already at full capacity.", 409, "BOOKING_SLOT_FULL");
        }
      }

      const updRes = await client.query(
        `UPDATE public.bookings
         SET scheduled_date = $2::date, start_time = $3::time, end_time = $4::time, status = 'rescheduled'
         WHERE id = $1
         RETURNING *`,
        [id, d.scheduledDate, d.startTime, d.endTime]
      );

      await recordStatusHistory(
        {
          recordType: "booking",
          recordId: id,
          customerId: bk.customer_id,
          previousStatus: bk.status,
          newStatus: "rescheduled",
          changedByAdminId: actor.id,
          changedByLabel: actor.fullName,
          reasonNote: d.reasonNote || `Rescheduled to ${d.scheduledDate} ${d.startTime}–${d.endTime}`,
        },
        client
      );

      return updRes.rows[0];
    });

    if (d.notifyCustomer) {
      const custRes = await query<{ full_name: string; email: string | null }>(
        `SELECT full_name, email FROM public.customers WHERE id = $1`,
        [updated.customer_id]
      );
      const cust = custRes.rows[0];
      if (cust?.email) {
        await sendBookingConfirmationEmail({
          toCustomerEmail: cust.email,
          customerName: cust.full_name,
          referenceCode: updated.reference_code,
          serviceType: updated.service_type,
          scheduledDate: d.scheduledDate,
          startTime: d.startTime,
          endTime: d.endTime,
          postcode: updated.postcode,
          statusLabel: "Rescheduled",
        });
      }
    }

    await recordAuditLog({
      adminId: actor.id,
      actorEmail: actor.email,
      action: "booking_rescheduled",
      resourceType: "booking",
      resourceId: id,
      details: d,
      ipAddress: req.ip,
    });

    res.json({ success: true, booking: updated });
  } catch (err) {
    next(err);
  }
}

export async function updateBookingStatus(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const id = String(req.params.id);
    const { status, recordType, reasonNote, notifyCustomer } = req.body as {
      status: string;
      recordType?: "booking" | "service";
      reasonNote?: string;
      notifyCustomer?: boolean;
    };
    const targetType = recordType === "service" ? "service" : "booking";
    const actor = req.admin!;

    const result = await updateEntityStatus({
      recordType: targetType,
      recordId: id,
      newStatus: status,
      changedByAdminId: actor.id,
      changedByLabel: actor.fullName,
      reasonNote,
    });

    if (notifyCustomer && result.customerId) {
      const cRes = await query<{
        reference_code: string;
        service_type: string;
        scheduled_date: Date;
        full_name: string;
        email: string | null;
      }>(
        `SELECT b.reference_code, b.service_type, b.scheduled_date, c.full_name, c.email
         FROM public.bookings b INNER JOIN public.customers c ON c.id = b.customer_id
         WHERE b.id = $1`,
        [id]
      );
      const info = cRes.rows[0];
      if (info?.email) {
        await sendTransactionalEmail({
          to: info.email,
          subject: `[${info.reference_code}] Cleaning Appointment Update: ${result.label}`,
          text: `Hello ${info.full_name},\n\nYour booking [${info.reference_code}] (${info.service_type}) status has been updated to: ${result.label}.\n\nIf you need any assistance, please reply to this email or call +44 7848 116898.`,
        });
      }
    }

    const bkMeta = await query<{
      reference_code: string;
      quote_request_id: string | null;
      status: string;
      service_job_status: string;
    }>(
      `SELECT reference_code, quote_request_id, status, service_job_status FROM public.bookings WHERE id = $1`,
      [id]
    );
    const bkRef = bkMeta.rows[0]?.reference_code || null;
    const linkedQuoteId = bkMeta.rows[0]?.quote_request_id || null;

    // Keep booking status and service_job_status consistent on the same booking (never altering other bookings)
    if (result.newStatus === "completed" || result.newStatus === "cancelled") {
      if (targetType === "service" && bkMeta.rows[0]?.status !== result.newStatus) {
        await updateEntityStatus({
          recordType: "booking",
          recordId: id,
          newStatus: result.newStatus,
          changedByAdminId: actor.id,
          changedByLabel: actor.fullName,
          reasonNote: `Aligned with job status (${result.label})`,
        });
      } else if (targetType === "booking" && bkMeta.rows[0]?.service_job_status !== result.newStatus) {
        await updateEntityStatus({
          recordType: "service",
          recordId: id,
          newStatus: result.newStatus,
          changedByAdminId: actor.id,
          changedByLabel: actor.fullName,
          reasonNote: `Aligned with booking status (${result.label})`,
        });
      }
    } else if (
      targetType === "booking" &&
      result.newStatus === "in_progress" &&
      bkMeta.rows[0]?.service_job_status !== "in_progress"
    ) {
      await updateEntityStatus({
        recordType: "service",
        recordId: id,
        newStatus: "in_progress",
        changedByAdminId: actor.id,
        changedByLabel: actor.fullName,
        reasonNote: "Aligned with booking status (In Progress)",
      });
    }

    await recordRequestHandler({
      recordType: "booking",
      recordId: id,
      adminId: actor.id,
      adminName: actor.fullName,
      actionSummary: `Updated ${targetType} status to ${result.label}`,
    });

    // Sync parent quote_request when booking/service status becomes completed, cancelled, or in_progress
    if (linkedQuoteId && (result.newStatus === "completed" || result.newStatus === "cancelled" || result.newStatus === "in_progress")) {
      const qCheck = await query<{ status: string }>(
        `SELECT status FROM public.quote_requests WHERE id = $1 AND deleted_at IS NULL`,
        [linkedQuoteId]
      );
      const currentQuoteStatus = qCheck.rows[0]?.status;

      if (result.newStatus === "completed" && currentQuoteStatus && currentQuoteStatus !== "completed") {
        const openSiblings = await query<{ cnt: string }>(
          `SELECT COUNT(*)::text AS cnt FROM public.bookings
           WHERE quote_request_id = $1 AND deleted_at IS NULL
             AND status NOT IN ('completed', 'cancelled') AND service_job_status <> 'completed'`,
          [linkedQuoteId]
        );
        if (Number(openSiblings.rows[0]?.cnt || 0) === 0) {
          await updateEntityStatus({
            recordType: "quote",
            recordId: linkedQuoteId,
            newStatus: "completed",
            changedByAdminId: actor.id,
            changedByLabel: actor.fullName,
            reasonNote: `Synced automatically when booking ${bkRef || id} was marked completed`,
          });
          await query(
            `UPDATE public.conversations SET status = 'resolved', unread_count = 0
             WHERE quote_request_id = $1 AND deleted_at IS NULL AND status IN ('unread', 'read', 'pending_response', 'replied', 'awaiting_customer')`,
            [linkedQuoteId]
          );
          broadcastAdminEvent("quote_updated", { id: linkedQuoteId, status: "completed" });
        }
      } else if (result.newStatus === "cancelled" && currentQuoteStatus && currentQuoteStatus !== "cancelled") {
        const nonCancelledSiblings = await query<{ cnt: string }>(
          `SELECT COUNT(*)::text AS cnt FROM public.bookings
           WHERE quote_request_id = $1 AND deleted_at IS NULL AND status <> 'cancelled'`,
          [linkedQuoteId]
        );
        if (Number(nonCancelledSiblings.rows[0]?.cnt || 0) === 0) {
          await updateEntityStatus({
            recordType: "quote",
            recordId: linkedQuoteId,
            newStatus: "cancelled",
            changedByAdminId: actor.id,
            changedByLabel: actor.fullName,
            reasonNote: `Synced automatically when booking ${bkRef || id} was cancelled`,
          });
          await query(
            `UPDATE public.conversations SET status = 'resolved', unread_count = 0
             WHERE quote_request_id = $1 AND deleted_at IS NULL AND status IN ('unread', 'read', 'pending_response', 'replied', 'awaiting_customer')`,
            [linkedQuoteId]
          );
          broadcastAdminEvent("quote_updated", { id: linkedQuoteId, status: "cancelled" });
        }
      } else if (
        result.newStatus === "in_progress" &&
        currentQuoteStatus &&
        ["new", "pending", "reviewed", "quoted", "approved"].includes(currentQuoteStatus)
      ) {
        await updateEntityStatus({
          recordType: "quote",
          recordId: linkedQuoteId,
          newStatus: "in_progress",
          changedByAdminId: actor.id,
          changedByLabel: actor.fullName,
          reasonNote: `Synced automatically when booking ${bkRef || id} moved to In Progress`,
        });
        broadcastAdminEvent("quote_updated", { id: linkedQuoteId, status: "in_progress" });
      }
    }

    await recordAuditLog({
      adminId: actor.id,
      actorEmail: actor.email,
      action: `${targetType}_status_changed`,
      resourceType: "booking",
      resourceId: id,
      resourceReference: bkRef,
      details: { referenceCode: bkRef, previousStatus: result.previousStatus, newStatus: result.newStatus, reasonNote },
      ipAddress: req.ip,
    });

    broadcastAdminEvent("booking_updated", { id, status: result.newStatus });
    res.json({ success: true, ...result });
  } catch (err) {
    next(err);
  }
}

export async function attendBooking(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const id = String(req.params.id);
    const { actionSummary } = (req.body || {}) as { actionSummary?: string };
    const actor = req.admin!;

    const check = await query<{ id: string; reference_code: string }>(
      `SELECT id, reference_code FROM public.bookings WHERE id = $1 AND deleted_at IS NULL`,
      [id]
    );
    if (!check.rows[0]) throw new AppError("Booking not found.", 404);

    await recordRequestHandler({
      recordType: "booking",
      recordId: id,
      adminId: actor.id,
      adminName: actor.fullName,
      actionSummary: actionSummary?.trim() || "Attended to booking",
    });

    await recordAuditLog({
      adminId: actor.id,
      actorEmail: actor.email,
      action: "booking_attended",
      resourceType: "booking",
      resourceId: id,
      resourceReference: check.rows[0].reference_code,
      details: { referenceCode: check.rows[0].reference_code },
      ipAddress: req.ip,
    });

    res.json({ success: true, message: `Recorded ${actor.fullName} as attending to ${check.rows[0].reference_code}.` });
  } catch (err) {
    next(err);
  }
}

export async function deleteBooking(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const id = String(req.params.id);
    const deleted = await softDeleteByType("booking", id, req);
    res.json({ success: true, message: `Booking ${deleted.referenceCode} moved to Trash.` });
  } catch (err) {
    next(err);
  }
}
