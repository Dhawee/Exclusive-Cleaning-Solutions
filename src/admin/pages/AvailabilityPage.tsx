"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Save, Plus, Trash2, CheckCircle2, AlertCircle } from "lucide-react";
import { AdminShell } from "../layouts/AdminShell";
import { adminFetch } from "../utils/api";
import { useAdminAuth } from "../utils/auth";
import { useAdminToast } from "../components/AdminToast";
import { formatDateOnly } from "../utils/formatters";

interface WeeklyRule {
  day_of_week: number;
  is_working_day: boolean;
  start_time: string;
  end_time: string;
  slot_duration_minutes: number;
  max_bookings_per_slot: number;
  max_bookings_per_day: number;
}

interface DateOverride {
  id: string;
  override_date: string;
  start_time: string | null;
  end_time: string | null;
  is_available: boolean;
  max_bookings: number | null;
  reason: string | null;
}

interface PreviewDay {
  date: string;
  isAvailable: boolean;
  reason?: string;
  dayCapacity: number;
  dayBookedCount: number;
  slots: Array<{ label: string; remaining: number; capacity: number; available: boolean }>;
}

const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

export function AvailabilityPage() {
  const { hasPermission } = useAdminAuth();
  const toast = useAdminToast();
  const canEdit = hasPermission("availability.edit");

  const [rules, setRules] = useState<WeeklyRule[]>([]);
  const [overrides, setOverrides] = useState<DateOverride[]>([]);
  const [preview, setPreview] = useState<PreviewDay[]>([]);
  const [banner, setBanner] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [saving, setSaving] = useState(false);

  const [ovForm, setOvForm] = useState({
    overrideDate: new Date().toISOString().slice(0, 10),
    startTime: "",
    endTime: "",
    isAvailable: false,
    maxBookings: "",
    reason: "",
  });

  const loadAvailability = useCallback(async () => {
    const res = await adminFetch<{
      weeklyRules: WeeklyRule[];
      dateOverrides: DateOverride[];
      preview: PreviewDay[];
    }>("/api/admin/availability?days=21");
    setRules(res.weeklyRules);
    setOverrides(res.dateOverrides);
    setPreview(res.preview);
  }, []);

  useEffect(() => {
    loadAvailability();
  }, [loadAvailability]);

  const updateRuleField = (dow: number, patch: Partial<WeeklyRule>) => {
    setRules((prev) => prev.map((r) => (r.day_of_week === dow ? { ...r, ...patch } : r)));
  };

  const handleSaveRules = async () => {
    setSaving(true);
    setBanner(null);
    try {
      await adminFetch("/api/admin/availability/weekly", {
        method: "PUT",
        body: JSON.stringify({
          rules: rules.map((r) => ({
            dayOfWeek: Number(r.day_of_week),
            isWorkingDay: Boolean(r.is_working_day),
            startTime: String(r.start_time).slice(0, 5),
            endTime: String(r.end_time).slice(0, 5),
            slotDurationMinutes: Number(r.slot_duration_minutes),
            maxBookingsPerSlot: Number(r.max_bookings_per_slot),
            maxBookingsPerDay: Number(r.max_bookings_per_day),
          })),
        }),
      });
      const msg = "Weekly working hours & slot capacities saved to Supabase and live on website.";
      setBanner({ type: "ok", text: msg });
      toast.success(msg);
      await loadAvailability();
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to save weekly schedule.";
      setBanner({ type: "err", text: msg });
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  };

  const handleAddOverride = async (e: React.FormEvent) => {
    e.preventDefault();
    setBanner(null);
    try {
      await adminFetch("/api/admin/availability/overrides", {
        method: "POST",
        body: JSON.stringify({
          overrideDate: ovForm.overrideDate,
          startTime: ovForm.startTime || null,
          endTime: ovForm.endTime || null,
          isAvailable: ovForm.isAvailable,
          maxBookings: ovForm.maxBookings ? Number(ovForm.maxBookings) : null,
          reason: ovForm.reason || undefined,
        }),
      });
      setOvForm({ ...ovForm, startTime: "", endTime: "", maxBookings: "", reason: "" });
      setBanner({ type: "ok", text: "Date/slot override added." });
      toast.success("Date/slot override added.");
      await loadAvailability();
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to create override.";
      setBanner({ type: "err", text: msg });
      toast.error(msg);
    }
  };

  const handleDeleteOverride = async (id: string) => {
    try {
      await adminFetch(`/api/admin/availability/overrides/${id}`, { method: "DELETE" });
      toast.success("Availability override removed.");
      await loadAvailability();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to remove override.");
    }
  };

  return (
    <AdminShell
      title="Cleaning Availability & Schedule Management"
      subtitle="Control working days, appointment time slots, capacities, holiday blocks, and special openings."
    >
      <div className="space-y-6">
        {banner && (
          <div
            className={`p-3.5 rounded-xl text-xs flex items-center gap-2 border ${
              banner.type === "ok"
                ? "bg-emerald-50 border-emerald-200 text-emerald-800"
                : "bg-red-50 border-red-200 text-red-700"
            }`}
          >
            {banner.type === "ok" ? <CheckCircle2 className="w-4 h-4" /> : <AlertCircle className="w-4 h-4" />}
            <span>{banner.text}</span>
          </div>
        )}

        {/* Weekly Working Hours */}
        <div className="ecs-admin-card p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-bold text-slate-900">Weekly Operating Schedule &amp; Slot Limits</h2>
              <p className="text-xs text-slate-500">Customers can only book during open working hours &amp; available slot capacity.</p>
            </div>
            {canEdit && (
              <button
                type="button"
                disabled={saving}
                onClick={handleSaveRules}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#102B4E] text-white text-xs font-bold hover:bg-[#0B203B]"
              >
                <Save className="w-3.5 h-3.5 text-[#28ABE3]" />
                <span>{saving ? "Saving..." : "Save Weekly Rules"}</span>
              </button>
            )}
          </div>

          <div className="w-full overflow-x-auto lg:overflow-x-visible ecs-admin-scrollbar">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold">
                <tr>
                  <th className="p-2 sm:p-2.5">Day</th>
                  <th className="p-2 sm:p-2.5">Open</th>
                  <th className="p-2 sm:p-2.5 hidden sm:table-cell">Start</th>
                  <th className="p-2 sm:p-2.5 hidden sm:table-cell">End</th>
                  <th className="p-2 sm:p-2.5 hidden xl:table-cell">Slot (mins)</th>
                  <th className="p-2 sm:p-2.5">Max/Slot</th>
                  <th className="p-2 sm:p-2.5">Max/Day</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rules.map((r) => (
                  <tr key={r.day_of_week}>
                    <td className="p-2.5 font-bold text-slate-800">{DAY_NAMES[r.day_of_week]}</td>
                    <td className="p-2.5">
                      <input
                        type="checkbox"
                        disabled={!canEdit}
                        checked={r.is_working_day}
                        onChange={(e) => updateRuleField(r.day_of_week, { is_working_day: e.target.checked })}
                      />
                    </td>
                    <td className="p-2.5 hidden sm:table-cell">
                      <input
                        type="time"
                        disabled={!canEdit || !r.is_working_day}
                        value={String(r.start_time).slice(0, 5)}
                        onChange={(e) => updateRuleField(r.day_of_week, { start_time: e.target.value })}
                        className="rounded-lg border border-slate-200 px-2 py-1"
                      />
                    </td>
                    <td className="p-2.5 hidden sm:table-cell">
                      <input
                        type="time"
                        disabled={!canEdit || !r.is_working_day}
                        value={String(r.end_time).slice(0, 5)}
                        onChange={(e) => updateRuleField(r.day_of_week, { end_time: e.target.value })}
                        className="rounded-lg border border-slate-200 px-2 py-1"
                      />
                    </td>
                    <td className="p-2 sm:p-2.5 hidden xl:table-cell">
                      <input
                        type="number"
                        min={30}
                        step={30}
                        disabled={!canEdit || !r.is_working_day}
                        value={r.slot_duration_minutes}
                        onChange={(e) => updateRuleField(r.day_of_week, { slot_duration_minutes: Number(e.target.value) })}
                        className="w-16 rounded-lg border border-slate-200 px-2 py-1"
                      />
                    </td>
                    <td className="p-2.5">
                      <input
                        type="number"
                        min={0}
                        disabled={!canEdit || !r.is_working_day}
                        value={r.max_bookings_per_slot}
                        onChange={(e) => updateRuleField(r.day_of_week, { max_bookings_per_slot: Number(e.target.value) })}
                        className="w-14 rounded-lg border border-slate-200 px-2 py-1"
                      />
                    </td>
                    <td className="p-2.5">
                      <input
                        type="number"
                        min={0}
                        disabled={!canEdit || !r.is_working_day}
                        value={r.max_bookings_per_day}
                        onChange={(e) => updateRuleField(r.day_of_week, { max_bookings_per_day: Number(e.target.value) })}
                        className="w-14 rounded-lg border border-slate-200 px-2 py-1"
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Date Overrides & Holidays + 21-Day Live Preview */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-5 ecs-admin-card p-6 space-y-4">
            <h2 className="text-sm font-bold text-slate-900">Date Blocks &amp; Special Availability</h2>
            {canEdit && (
              <form onSubmit={handleAddOverride} className="space-y-3 text-xs bg-slate-50 p-4 rounded-2xl border border-slate-200">
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Date *</label>
                    <input
                      type="date"
                      required
                      value={ovForm.overrideDate}
                      onChange={(e) => setOvForm({ ...ovForm, overrideDate: e.target.value })}
                      className="w-full rounded-xl border border-slate-300 px-2.5 py-2 bg-white"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Availability Mode</label>
                    <select
                      value={ovForm.isAvailable ? "open" : "blocked"}
                      onChange={(e) => setOvForm({ ...ovForm, isAvailable: e.target.value === "open" })}
                      className="w-full rounded-xl border border-slate-300 px-2.5 py-2 bg-white"
                    >
                      <option value="blocked">Block / Unavailable</option>
                      <option value="open">Special Opening / Custom Hours</option>
                    </select>
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="block text-[11px] text-slate-600 mb-1">Start (optional)</label>
                    <input
                      type="time"
                      value={ovForm.startTime}
                      onChange={(e) => setOvForm({ ...ovForm, startTime: e.target.value })}
                      className="w-full rounded-xl border border-slate-300 px-2 py-1.5 bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-600 mb-1">End (optional)</label>
                    <input
                      type="time"
                      value={ovForm.endTime}
                      onChange={(e) => setOvForm({ ...ovForm, endTime: e.target.value })}
                      className="w-full rounded-xl border border-slate-300 px-2 py-1.5 bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-600 mb-1">Max Capacity</label>
                    <input
                      type="number"
                      min={0}
                      placeholder="Default"
                      value={ovForm.maxBookings}
                      onChange={(e) => setOvForm({ ...ovForm, maxBookings: e.target.value })}
                      className="w-full rounded-xl border border-slate-300 px-2 py-1.5 bg-white"
                    />
                  </div>
                </div>
                <input
                  placeholder="Reason (e.g. Bank Holiday, Team Training, Special Sunday Opening)"
                  value={ovForm.reason}
                  onChange={(e) => setOvForm({ ...ovForm, reason: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 bg-white"
                />
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#102B4E] text-white font-bold"
                >
                  <Plus className="w-3.5 h-3.5 text-[#28ABE3]" />
                  <span>Add Date Override</span>
                </button>
              </form>
            )}

            <div className="space-y-2 max-h-64 overflow-y-auto ecs-admin-scrollbar">
              {overrides.map((o) => (
                <div key={o.id} className="p-3 rounded-xl border border-slate-200 flex items-center justify-between text-xs">
                  <div>
                    <div className="font-bold text-slate-900">
                      {formatDateOnly(o.override_date)}{" "}
                      {o.start_time ? `(${String(o.start_time).slice(0, 5)}–${String(o.end_time || "").slice(0, 5)})` : "(Full Day)"}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      <span className={o.is_available ? "text-emerald-700 font-semibold" : "text-red-600 font-semibold"}>
                        {o.is_available ? "Available" : "Blocked"}
                      </span>
                      {o.reason ? ` • ${o.reason}` : ""}
                    </div>
                  </div>
                  {canEdit && (
                    <button
                      type="button"
                      onClick={() => handleDeleteOverride(o.id)}
                      className="p-1.5 rounded-lg text-red-600 hover:bg-red-50"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              ))}
              {overrides.length === 0 && <p className="text-xs text-slate-400">No upcoming date overrides.</p>}
            </div>
          </div>

          <div className="lg:col-span-7 ecs-admin-card p-6 space-y-4">
            <h2 className="text-sm font-bold text-slate-900">Live Customer Availability Preview (Next 21 Days)</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-h-[460px] overflow-y-auto ecs-admin-scrollbar pr-1">
              {preview.map((day) => (
                <div
                  key={day.date}
                  className={`p-3.5 rounded-xl border text-xs space-y-2 ${
                    day.isAvailable ? "bg-white border-slate-200" : "bg-slate-50 border-slate-200 opacity-70"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-900">{formatDateOnly(day.date)}</span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        day.isAvailable ? "bg-emerald-50 text-emerald-700" : "bg-slate-200 text-slate-600"
                      }`}
                    >
                      {day.isAvailable ? `${day.dayBookedCount}/${day.dayCapacity} booked` : day.reason || "Closed"}
                    </span>
                  </div>
                  {day.slots.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {day.slots.map((slot) => (
                        <span
                          key={slot.label}
                          className={`px-2 py-0.5 rounded-md text-[10px] font-medium border ${
                            slot.available
                              ? "bg-blue-50 text-[#102B4E] border-blue-200"
                              : "bg-red-50 text-red-600 border-red-200 line-through"
                          }`}
                        >
                          {slot.label} ({slot.remaining} left)
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </AdminShell>
  );
}
