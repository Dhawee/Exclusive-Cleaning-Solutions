import { NextFunction, Request, Response } from "express";
import { z } from "zod";
import { query } from "../config/database";
import { recordAuditLog } from "../services/auditService";

const estimatorUpdateSchema = z.object({
  baseHours: z.coerce.number().min(0.5).max(24),
  bedroomIncrementHours: z.coerce.number().min(0).max(10),
  bathroomIncrementHours: z.coerce.number().min(0).max(10),
  minHours: z.coerce.number().min(0.5).max(24),
  minBedrooms: z.coerce.number().int().min(1).max(10),
  maxBedrooms: z.coerce.number().int().min(1).max(15),
  minBathrooms: z.coerce.number().int().min(1).max(10),
  maxBathrooms: z.coerce.number().int().min(1).max(15),
  serviceMultipliers: z
    .array(
      z.object({
        key: z.string().min(1).max(60),
        label: z.string().min(1).max(80),
        multiplier: z.coerce.number().min(0.1).max(10),
        active: z.boolean().default(true),
      })
    )
    .min(1),
  frequencyRates: z
    .array(
      z.object({
        key: z.string().min(1).max(60),
        label: z.string().min(1).max(80),
        hourlyRate: z.coerce.number().min(1).max(500),
        active: z.boolean().default(true),
      })
    )
    .min(1),
  rangeLowerOffset: z.coerce.number().min(0).max(200),
  rangeUpperOffset: z.coerce.number().min(0).max(500),
  currencySymbol: z.string().min(1).max(5).default("£"),
  guideBadge: z.string().min(1).max(40),
  subtitle: z.string().min(1).max(160),
  disclaimer: z.string().min(1).max(500),
});

export async function getEstimatorSettingsAdmin(_req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const result = await query(
      `SELECT e.*, a.full_name AS updated_by_name
       FROM public.estimator_settings e
       LEFT JOIN public.administrators a ON a.id = e.updated_by
       WHERE e.config_key = 'default' LIMIT 1`
    );
    const row = result.rows[0];
    res.json({
      success: true,
      settings: row
        ? {
            baseHours: Number(row.base_hours),
            bedroomIncrementHours: Number(row.bedroom_increment_hours),
            bathroomIncrementHours: Number(row.bathroom_increment_hours),
            minHours: Number(row.min_hours),
            minBedrooms: Number(row.min_bedrooms),
            maxBedrooms: Number(row.max_bedrooms),
            minBathrooms: Number(row.min_bathrooms),
            maxBathrooms: Number(row.max_bathrooms),
            serviceMultipliers: row.service_multipliers,
            frequencyRates: row.frequency_rates,
            rangeLowerOffset: Number(row.range_lower_offset),
            rangeUpperOffset: Number(row.range_upper_offset),
            currencySymbol: row.currency_symbol,
            guideBadge: row.guide_badge,
            subtitle: row.subtitle,
            disclaimer: row.disclaimer,
            updatedAt: row.updated_at,
            updatedByName: row.updated_by_name,
          }
        : null,
    });
  } catch (err) {
    next(err);
  }
}

export async function updateEstimatorSettingsAdmin(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const parsed = estimatorUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        errors: parsed.error.flatten().fieldErrors,
        message: "Invalid estimator configuration.",
      });
      return;
    }

    const d = parsed.data;
    const actor = req.admin!;

    await query(
      `INSERT INTO public.estimator_settings (
        config_key, base_hours, bedroom_increment_hours, bathroom_increment_hours,
        min_hours, min_bedrooms, max_bedrooms, min_bathrooms, max_bathrooms,
        service_multipliers, frequency_rates, range_lower_offset, range_upper_offset,
        currency_symbol, guide_badge, subtitle, disclaimer, updated_by
      ) VALUES ('default', $1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb, $10::jsonb, $11, $12, $13, $14, $15, $16, $17)
      ON CONFLICT (config_key) DO UPDATE SET
        base_hours = EXCLUDED.base_hours,
        bedroom_increment_hours = EXCLUDED.bedroom_increment_hours,
        bathroom_increment_hours = EXCLUDED.bathroom_increment_hours,
        min_hours = EXCLUDED.min_hours,
        min_bedrooms = EXCLUDED.min_bedrooms,
        max_bedrooms = EXCLUDED.max_bedrooms,
        min_bathrooms = EXCLUDED.min_bathrooms,
        max_bathrooms = EXCLUDED.max_bathrooms,
        service_multipliers = EXCLUDED.service_multipliers,
        frequency_rates = EXCLUDED.frequency_rates,
        range_lower_offset = EXCLUDED.range_lower_offset,
        range_upper_offset = EXCLUDED.range_upper_offset,
        currency_symbol = EXCLUDED.currency_symbol,
        guide_badge = EXCLUDED.guide_badge,
        subtitle = EXCLUDED.subtitle,
        disclaimer = EXCLUDED.disclaimer,
        updated_by = EXCLUDED.updated_by`,
      [
        d.baseHours,
        d.bedroomIncrementHours,
        d.bathroomIncrementHours,
        d.minHours,
        d.minBedrooms,
        d.maxBedrooms,
        d.minBathrooms,
        d.maxBathrooms,
        JSON.stringify(d.serviceMultipliers),
        JSON.stringify(d.frequencyRates),
        d.rangeLowerOffset,
        d.rangeUpperOffset,
        d.currencySymbol,
        d.guideBadge,
        d.subtitle,
        d.disclaimer,
        actor.id,
      ]
    );

    await recordAuditLog({
      adminId: actor.id,
      actorEmail: actor.email,
      action: "estimator_settings_updated",
      resourceType: "estimator_settings",
      resourceId: "default",
      details: d,
      ipAddress: req.ip,
    });

    res.json({ success: true, message: "Estimator settings updated and published live." });
  } catch (err) {
    next(err);
  }
}
