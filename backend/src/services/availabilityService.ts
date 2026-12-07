import { query } from "../config/database";
import { AppError } from "../middleware/errorHandler";

export interface TimeSlotAvailability {
  startTime: string; // HH:MM
  endTime: string;   // HH:MM
  label: string;
  capacity: number;
  bookedCount: number;
  remaining: number;
  available: boolean;
}

export interface DayAvailability {
  date: string; // YYYY-MM-DD
  dayOfWeek: number;
  isAvailable: boolean;
  reason?: string;
  dayCapacity: number;
  dayBookedCount: number;
  slots: TimeSlotAvailability[];
}

function timeToMinutes(t: string): number {
  const [h, m] = t.split(":").map(Number);
  return h * 60 + m;
}

function minutesToTime(mins: number): string {
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

export async function getAvailabilityRange(fromDate: string, days = 30): Promise<DayAvailability[]> {
  const boundedDays = Math.min(Math.max(days, 1), 90);
  const start = new Date(`${fromDate}T00:00:00Z`);
  if (Number.isNaN(start.getTime())) {
    throw new AppError("Invalid start date.", 400);
  }

  const end = new Date(start);
  end.setUTCDate(end.getUTCDate() + boundedDays - 1);
  const endDateStr = end.toISOString().slice(0, 10);

  const [rulesRes, overridesRes, bookingsRes] = await Promise.all([
    query<{
      day_of_week: number;
      is_working_day: boolean;
      start_time: string;
      end_time: string;
      slot_duration_minutes: number;
      max_bookings_per_slot: number;
      max_bookings_per_day: number;
    }>(`SELECT * FROM public.availability_weekly_rules ORDER BY day_of_week ASC`),
    query<{
      override_date: Date | string;
      start_time: string | null;
      end_time: string | null;
      is_available: boolean;
      max_bookings: number | null;
      reason: string | null;
    }>(
      `SELECT * FROM public.availability_date_overrides
       WHERE override_date BETWEEN $1 AND $2
       ORDER BY created_at DESC`,
      [fromDate, endDateStr]
    ),
    query<{
      scheduled_date: Date | string;
      start_time: string;
      cnt: string;
    }>(
      `SELECT scheduled_date, TO_CHAR(start_time, 'HH24:MI') AS start_time, COUNT(*)::text AS cnt
       FROM public.bookings
       WHERE scheduled_date BETWEEN $1 AND $2
         AND deleted_at IS NULL
         AND status NOT IN ('cancelled', 'no_show')
       GROUP BY scheduled_date, start_time`,
      [fromDate, endDateStr]
    ),
  ]);

  const rulesByDow = new Map(rulesRes.rows.map((r) => [Number(r.day_of_week), r]));

  const overridesByDate = new Map<string, typeof overridesRes.rows>();
  for (const ov of overridesRes.rows) {
    const dStr =
      ov.override_date instanceof Date
        ? ov.override_date.toISOString().slice(0, 10)
        : String(ov.override_date).slice(0, 10);
    const list = overridesByDate.get(dStr) || [];
    list.push(ov);
    overridesByDate.set(dStr, list);
  }

  const slotCounts = new Map<string, number>();
  const dayCounts = new Map<string, number>();
  for (const b of bookingsRes.rows) {
    const dStr =
      b.scheduled_date instanceof Date
        ? b.scheduled_date.toISOString().slice(0, 10)
        : String(b.scheduled_date).slice(0, 10);
    const cnt = Number(b.cnt);
    slotCounts.set(`${dStr}|${b.start_time}`, cnt);
    dayCounts.set(dStr, (dayCounts.get(dStr) || 0) + cnt);
  }

  const todayStr = new Date().toISOString().slice(0, 10);
  const result: DayAvailability[] = [];

  for (let i = 0; i < boundedDays; i++) {
    const d = new Date(start);
    d.setUTCDate(start.getUTCDate() + i);
    const dateStr = d.toISOString().slice(0, 10);
    const dow = d.getUTCDay();

    if (dateStr < todayStr) {
      result.push({
        date: dateStr,
        dayOfWeek: dow,
        isAvailable: false,
        reason: "Past date",
        dayCapacity: 0,
        dayBookedCount: 0,
        slots: [],
      });
      continue;
    }

    const rule = rulesByDow.get(dow);
    const overrides = overridesByDate.get(dateStr) || [];
    const dayOverride = overrides.find((o) => !o.start_time && !o.end_time);

    if (dayOverride && !dayOverride.is_available) {
      result.push({
        date: dateStr,
        dayOfWeek: dow,
        isAvailable: false,
        reason: dayOverride.reason || "Blocked date",
        dayCapacity: 0,
        dayBookedCount: dayCounts.get(dateStr) || 0,
        slots: [],
      });
      continue;
    }

    if (!dayOverride && (!rule || !rule.is_working_day)) {
      result.push({
        date: dateStr,
        dayOfWeek: dow,
        isAvailable: false,
        reason: "Non-working day",
        dayCapacity: 0,
        dayBookedCount: dayCounts.get(dateStr) || 0,
        slots: [],
      });
      continue;
    }

    const windowStart = timeToMinutes(String(dayOverride?.start_time || rule?.start_time || "09:00").slice(0, 5));
    const windowEnd = timeToMinutes(String(dayOverride?.end_time || rule?.end_time || "17:00").slice(0, 5));
    const slotDuration = rule?.slot_duration_minutes || 120;
    const defaultSlotCap = dayOverride?.max_bookings ?? rule?.max_bookings_per_slot ?? 2;
    const dayCap = dayOverride?.max_bookings ?? rule?.max_bookings_per_day ?? 6;
    const dayBooked = dayCounts.get(dateStr) || 0;

    const slots: TimeSlotAvailability[] = [];
    for (let t = windowStart; t + slotDuration <= windowEnd; t += slotDuration) {
      const sTime = minutesToTime(t);
      const eTime = minutesToTime(t + slotDuration);
      const slotOv = overrides.find(
        (o) =>
          o.start_time &&
          sTime >= String(o.start_time).slice(0, 5) &&
          (!o.end_time || sTime < String(o.end_time).slice(0, 5))
      );

      const cap = slotOv
        ? slotOv.is_available
          ? (slotOv.max_bookings ?? defaultSlotCap)
          : 0
        : defaultSlotCap;

      const booked = slotCounts.get(`${dateStr}|${sTime}`) || 0;
      const dayRemaining = Math.max(0, dayCap - dayBooked);
      const slotRemaining = Math.max(0, cap - booked);
      const remaining = Math.min(slotRemaining, dayRemaining);

      slots.push({
        startTime: sTime,
        endTime: eTime,
        label: `${sTime} – ${eTime}`,
        capacity: cap,
        bookedCount: booked,
        remaining,
        available: remaining > 0,
      });
    }

    const hasAvailableSlot = slots.some((s) => s.available);
    result.push({
      date: dateStr,
      dayOfWeek: dow,
      isAvailable: hasAvailableSlot,
      reason: hasAvailableSlot ? dayOverride?.reason || undefined : "Fully booked",
      dayCapacity: dayCap,
      dayBookedCount: dayBooked,
      slots,
    });
  }

  return result;
}
