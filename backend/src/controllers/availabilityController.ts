import { NextFunction, Request, Response } from "express";
import { z } from "zod";
import { query, withTransaction } from "../config/database";
import { AppError } from "../middleware/errorHandler";
import { recordAuditLog } from "../services/auditService";
import { getAvailabilityRange } from "../services/availabilityService";

const weeklyRuleSchema = z.object({
  dayOfWeek: z.number().int().min(0).max(6),
  isWorkingDay: z.boolean(),
  startTime: z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/),
  endTime: z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/),
  slotDurationMinutes: z.number().int().min(30).max(480),
  maxBookingsPerSlot: z.number().int().min(0).max(50),
  maxBookingsPerDay: z.number().int().min(0).max(100),
});

const dateOverrideSchema = z.object({
  overrideDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  startTime: z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/).nullable().optional(),
  endTime: z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/).nullable().optional(),
  isAvailable: z.boolean(),
  maxBookings: z.number().int().min(0).max(100).nullable().optional(),
  reason: z.string().max(240).optional(),
});

export async function getAvailabilityAdmin(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const from =
      typeof req.query.from === "string" && /^\d{4}-\d{2}-\d{2}$/.test(req.query.from)
        ? req.query.from
        : new Date().toISOString().slice(0, 10);
    const days = req.query.days ? Number(req.query.days) : 30;

    const [rulesRes, overridesRes, preview] = await Promise.all([
      query(`SELECT * FROM public.availability_weekly_rules ORDER BY day_of_week ASC`),
      query(
        `SELECT o.*, a.full_name AS created_by_name
         FROM public.availability_date_overrides o
         LEFT JOIN public.administrators a ON a.id = o.created_by
         WHERE o.override_date >= CURRENT_DATE - INTERVAL '7 days'
         ORDER BY o.override_date ASC, o.start_time ASC NULLS FIRST`
      ),
      getAvailabilityRange(from, days),
    ]);

    res.json({
      success: true,
      weeklyRules: rulesRes.rows,
      dateOverrides: overridesRes.rows,
      preview,
    });
  } catch (err) {
    next(err);
  }
}

export async function updateWeeklyRules(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const schema = z.object({ rules: z.array(weeklyRuleSchema).min(1).max(7) });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ success: false, message: "Invalid weekly availability rules." });
      return;
    }

    const actor = req.admin!;
    await withTransaction(async (client) => {
      for (const r of parsed.data.rules) {
        await client.query(
          `INSERT INTO public.availability_weekly_rules (
            day_of_week, is_working_day, start_time, end_time,
            slot_duration_minutes, max_bookings_per_slot, max_bookings_per_day, updated_by
          ) VALUES ($1, $2, $3::time, $4::time, $5, $6, $7, $8)
          ON CONFLICT (day_of_week) DO UPDATE SET
            is_working_day = EXCLUDED.is_working_day,
            start_time = EXCLUDED.start_time,
            end_time = EXCLUDED.end_time,
            slot_duration_minutes = EXCLUDED.slot_duration_minutes,
            max_bookings_per_slot = EXCLUDED.max_bookings_per_slot,
            max_bookings_per_day = EXCLUDED.max_bookings_per_day,
            updated_by = EXCLUDED.updated_by`,
          [
            r.dayOfWeek,
            r.isWorkingDay,
            r.startTime,
            r.endTime,
            r.slotDurationMinutes,
            r.maxBookingsPerSlot,
            r.maxBookingsPerDay,
            actor.id,
          ]
        );
      }
    });

    await recordAuditLog({
      adminId: actor.id,
      actorEmail: actor.email,
      action: "availability_weekly_updated",
      resourceType: "availability",
      details: { rulesCount: parsed.data.rules.length },
      ipAddress: req.ip,
    });

    res.json({ success: true, message: "Weekly availability schedule saved." });
  } catch (err) {
    next(err);
  }
}

export async function createDateOverride(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const parsed = dateOverrideSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ success: false, message: "Invalid date override payload." });
      return;
    }

    const d = parsed.data;
    const actor = req.admin!;
    const inserted = await query(
      `INSERT INTO public.availability_date_overrides (
        override_date, start_time, end_time, is_available, max_bookings, reason, created_by
      ) VALUES ($1::date, $2::time, $3::time, $4, $5, $6, $7)
      RETURNING *`,
      [
        d.overrideDate,
        d.startTime || null,
        d.endTime || null,
        d.isAvailable,
        d.maxBookings ?? null,
        d.reason || null,
        actor.id,
      ]
    );

    await recordAuditLog({
      adminId: actor.id,
      actorEmail: actor.email,
      action: "availability_override_created",
      resourceType: "availability_override",
      resourceId: inserted.rows[0].id,
      details: d,
      ipAddress: req.ip,
    });

    res.status(201).json({ success: true, override: inserted.rows[0] });
  } catch (err) {
    next(err);
  }
}

export async function deleteDateOverride(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const id = String(req.params.id);
    const deleted = await query(`DELETE FROM public.availability_date_overrides WHERE id = $1 RETURNING id`, [id]);
    if (!deleted.rows[0]) throw new AppError("Availability override not found.", 404);

    await recordAuditLog({
      adminId: req.admin!.id,
      actorEmail: req.admin!.email,
      action: "availability_override_deleted",
      resourceType: "availability_override",
      resourceId: id,
      ipAddress: req.ip,
    });

    res.json({ success: true, message: "Override removed." });
  } catch (err) {
    next(err);
  }
}
