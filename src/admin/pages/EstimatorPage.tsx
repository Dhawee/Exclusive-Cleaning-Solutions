"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Save, Plus, Trash2, Calculator, CheckCircle2, AlertCircle } from "lucide-react";
import { AdminShell } from "../layouts/AdminShell";
import { EstimatorSettingsData } from "../types";
import { adminFetch } from "../utils/api";
import { useAdminAuth } from "../utils/auth";
import { useAdminToast } from "../components/AdminToast";

export function EstimatorPage() {
  const { hasPermission } = useAdminAuth();
  const toast = useAdminToast();
  const canEdit = hasPermission("estimator.edit");

  const [settings, setSettings] = useState<EstimatorSettingsData | null>(null);
  const [saving, setSaving] = useState(false);
  const [banner, setBanner] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  // Live preview inputs (typeable integer strings + clamped numbers)
  const [previewBedsInput, setPreviewBedsInput] = useState("2");
  const [previewBathsInput, setPreviewBathsInput] = useState("1");
  const [previewSvc, setPreviewSvc] = useState("residential");
  const [previewFreq, setPreviewFreq] = useState("weekly");

  const loadSettings = useCallback(async () => {
    const res = await adminFetch<{ settings: EstimatorSettingsData }>("/api/admin/estimator");
    if (res.settings) {
      setSettings(res.settings);
      const activeSvcs = res.settings.serviceMultipliers.filter((m) => m.active);
      const activeFreqs = res.settings.frequencyRates.filter((f) => f.active);
      if (activeSvcs[0]) setPreviewSvc(activeSvcs[0].key);
      if (activeFreqs[0]) setPreviewFreq(activeFreqs[0].key);
    }
  }, []);

  useEffect(() => {
    loadSettings();
  }, [loadSettings]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settings) return;
    setSaving(true);
    setBanner(null);
    try {
      await adminFetch("/api/admin/estimator", {
        method: "PUT",
        body: JSON.stringify(settings),
      });
      const msg = "Estimator pricing rules saved and reflected immediately on the quote estimator.";
      setBanner({ type: "ok", text: msg });
      toast.success(msg);
      await loadSettings();
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to save estimator settings.";
      setBanner({ type: "err", text: msg });
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  };

  if (!settings) {
    return (
      <AdminShell title="Ballpark Estimator Management" subtitle="Loading estimator configuration...">
        <div className="p-8 text-xs text-slate-500">Loading settings from Supabase...</div>
      </AdminShell>
    );
  }

  const previewBeds = Math.min(
    settings.maxBedrooms,
    Math.max(settings.minBedrooms, Number.parseInt(previewBedsInput || String(settings.minBedrooms), 10) || settings.minBedrooms)
  );
  const previewBaths = Math.min(
    settings.maxBathrooms,
    Math.max(settings.minBathrooms, Number.parseInt(previewBathsInput || String(settings.minBathrooms), 10) || settings.minBathrooms)
  );

  // Exact calculation formula matching QuoteEstimator.tsx
  const activeSvcs = settings.serviceMultipliers.filter((m) => m.active);
  const activeFreqs = settings.frequencyRates.filter((f) => f.active);
  let base = settings.baseHours;
  base += (previewBeds - 1) * settings.bedroomIncrementHours;
  base += (previewBaths - 1) * settings.bathroomIncrementHours;
  const svcObj = activeSvcs.find((m) => m.key === previewSvc) || activeSvcs[0];
  const mult = svcObj?.multiplier ?? 1;
  const hours = Math.max(settings.minHours, Math.round(base * mult * 2) / 2);
  const freqObj = activeFreqs.find((f) => f.key === previewFreq) || activeFreqs[0];
  const rate = freqObj?.hourlyRate ?? 22;
  const cost = Math.round(hours * rate);

  return (
    <AdminShell
      title="Interactive Ballpark Estimator Management"
      subtitle="Configure pricing rates, room time factors, and service multipliers without redeploying the frontend."
    >
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <form onSubmit={handleSave} className="lg:col-span-8 ecs-admin-card p-6 space-y-6 text-xs">
          {banner && (
            <div
              className={`p-3 rounded-xl flex items-center gap-2 border ${
                banner.type === "ok"
                  ? "bg-emerald-50 border-emerald-200 text-emerald-800"
                  : "bg-red-50 border-red-200 text-red-700"
              }`}
            >
              {banner.type === "ok" ? <CheckCircle2 className="w-4 h-4" /> : <AlertCircle className="w-4 h-4" />}
              <span>{banner.text}</span>
            </div>
          )}

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <label className="block font-bold text-slate-700 mb-1">Base Hours</label>
              <input
                type="number"
                step="0.25"
                disabled={!canEdit}
                value={settings.baseHours}
                onChange={(e) => setSettings({ ...settings, baseHours: Number(e.target.value) })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">Per Extra Bedroom (hrs)</label>
              <input
                type="number"
                step="0.25"
                disabled={!canEdit}
                value={settings.bedroomIncrementHours}
                onChange={(e) => setSettings({ ...settings, bedroomIncrementHours: Number(e.target.value) })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">Per Extra Bathroom (hrs)</label>
              <input
                type="number"
                step="0.25"
                disabled={!canEdit}
                value={settings.bathroomIncrementHours}
                onChange={(e) => setSettings({ ...settings, bathroomIncrementHours: Number(e.target.value) })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">Minimum Hours</label>
              <input
                type="number"
                step="0.5"
                disabled={!canEdit}
                value={settings.minHours}
                onChange={(e) => setSettings({ ...settings, minHours: Number(e.target.value) })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2"
              />
            </div>
          </div>

          {/* Service Multipliers */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-slate-800">Cleaning Standards &amp; Time Multipliers</h3>
              {canEdit && (
                <button
                  type="button"
                  onClick={() =>
                    setSettings({
                      ...settings,
                      serviceMultipliers: [
                        ...settings.serviceMultipliers,
                        { key: `custom_${Date.now()}`, label: "New Standard", multiplier: 1.2, active: true },
                      ],
                    })
                  }
                  className="inline-flex items-center gap-1 text-[#102B4E] font-bold hover:underline"
                >
                  <Plus className="w-3.5 h-3.5" /> Add Option
                </button>
              )}
            </div>
            <div className="space-y-2">
              {settings.serviceMultipliers.map((item, idx) => (
                <div key={item.key} className="flex flex-wrap items-center gap-2 bg-slate-50 p-2.5 rounded-xl border border-slate-200">
                  <input
                    disabled={!canEdit}
                    value={item.label}
                    onChange={(e) => {
                      const next = [...settings.serviceMultipliers];
                      next[idx] = { ...item, label: e.target.value };
                      setSettings({ ...settings, serviceMultipliers: next });
                    }}
                    placeholder="Display Label"
                    className="flex-1 rounded-lg border border-slate-300 px-2.5 py-1.5 bg-white"
                  />
                  <input
                    type="number"
                    step="0.1"
                    disabled={!canEdit}
                    value={item.multiplier}
                    onChange={(e) => {
                      const next = [...settings.serviceMultipliers];
                      next[idx] = { ...item, multiplier: Number(e.target.value) };
                      setSettings({ ...settings, serviceMultipliers: next });
                    }}
                    className="w-24 rounded-lg border border-slate-300 px-2.5 py-1.5 bg-white"
                  />
                  <label className="inline-flex items-center gap-1">
                    <input
                      type="checkbox"
                      disabled={!canEdit}
                      checked={item.active}
                      onChange={(e) => {
                        const next = [...settings.serviceMultipliers];
                        next[idx] = { ...item, active: e.target.checked };
                        setSettings({ ...settings, serviceMultipliers: next });
                      }}
                    />
                    Active
                  </label>
                  {canEdit && settings.serviceMultipliers.length > 1 && (
                    <button
                      type="button"
                      onClick={() =>
                        setSettings({
                          ...settings,
                          serviceMultipliers: settings.serviceMultipliers.filter((_, i) => i !== idx),
                        })
                      }
                      className="text-red-600 p-1"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* Frequency Hourly Rates */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-slate-800">Frequency Hourly Rates ({settings.currencySymbol}/hr)</h3>
              {canEdit && (
                <button
                  type="button"
                  onClick={() =>
                    setSettings({
                      ...settings,
                      frequencyRates: [
                        ...settings.frequencyRates,
                        { key: `freq_${Date.now()}`, label: "Monthly", hourlyRate: 20.5, active: true },
                      ],
                    })
                  }
                  className="inline-flex items-center gap-1 text-[#102B4E] font-bold hover:underline"
                >
                  <Plus className="w-3.5 h-3.5" /> Add Frequency
                </button>
              )}
            </div>
            <div className="space-y-2">
              {settings.frequencyRates.map((item, idx) => (
                <div key={item.key} className="flex flex-wrap items-center gap-2 bg-slate-50 p-2.5 rounded-xl border border-slate-200">
                  <input
                    disabled={!canEdit}
                    value={item.label}
                    onChange={(e) => {
                      const next = [...settings.frequencyRates];
                      next[idx] = { ...item, label: e.target.value };
                      setSettings({ ...settings, frequencyRates: next });
                    }}
                    className="flex-1 rounded-lg border border-slate-300 px-2.5 py-1.5 bg-white"
                  />
                  <input
                    type="number"
                    step="0.5"
                    disabled={!canEdit}
                    value={item.hourlyRate}
                    onChange={(e) => {
                      const next = [...settings.frequencyRates];
                      next[idx] = { ...item, hourlyRate: Number(e.target.value) };
                      setSettings({ ...settings, frequencyRates: next });
                    }}
                    className="w-24 rounded-lg border border-slate-300 px-2.5 py-1.5 bg-white"
                  />
                  <label className="inline-flex items-center gap-1">
                    <input
                      type="checkbox"
                      disabled={!canEdit}
                      checked={item.active}
                      onChange={(e) => {
                        const next = [...settings.frequencyRates];
                        next[idx] = { ...item, active: e.target.checked };
                        setSettings({ ...settings, frequencyRates: next });
                      }}
                    />
                    Active
                  </label>
                  {canEdit && settings.frequencyRates.length > 1 && (
                    <button
                      type="button"
                      onClick={() =>
                        setSettings({
                          ...settings,
                          frequencyRates: settings.frequencyRates.filter((_, i) => i !== idx),
                        })
                      }
                      className="text-red-600 p-1"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <label className="block font-bold text-slate-700 mb-1">Lower Range Offset</label>
              <input
                type="number"
                disabled={!canEdit}
                value={settings.rangeLowerOffset}
                onChange={(e) => setSettings({ ...settings, rangeLowerOffset: Number(e.target.value) })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">Upper Range Offset</label>
              <input
                type="number"
                disabled={!canEdit}
                value={settings.rangeUpperOffset}
                onChange={(e) => setSettings({ ...settings, rangeUpperOffset: Number(e.target.value) })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">Currency Symbol</label>
              <input
                disabled={!canEdit}
                value={settings.currencySymbol}
                onChange={(e) => setSettings({ ...settings, currencySymbol: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">Guide Badge</label>
              <input
                disabled={!canEdit}
                value={settings.guideBadge}
                onChange={(e) => setSettings({ ...settings, guideBadge: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2"
              />
            </div>
          </div>

          <div className="space-y-2">
            <label className="block font-bold text-slate-700">Estimator Disclaimer</label>
            <textarea
              rows={2}
              disabled={!canEdit}
              value={settings.disclaimer}
              onChange={(e) => setSettings({ ...settings, disclaimer: e.target.value })}
              className="w-full rounded-xl border border-slate-300 px-3 py-2"
            />
          </div>

          {canEdit && (
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#102B4E] text-white font-bold hover:bg-[#0B203B]"
            >
              <Save className="w-4 h-4 text-[#28ABE3]" />
              <span>{saving ? "Saving..." : "Publish Estimator Settings"}</span>
            </button>
          )}
        </form>

        {/* Live Estimator Preview Card */}
        <div className="lg:col-span-4 ecs-admin-card p-6 space-y-4 h-fit">
          <div className="flex items-center gap-2">
            <Calculator className="w-5 h-5 text-[#28ABE3]" />
            <h2 className="text-sm font-bold text-slate-900">Live Calculation Preview</h2>
          </div>

          <div className="space-y-3 text-xs">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="font-semibold text-slate-700 block mb-1">
                  Bedrooms ({settings.minBedrooms}–{settings.maxBedrooms})
                </label>
                <input
                  type="number"
                  step={1}
                  min={settings.minBedrooms}
                  max={settings.maxBedrooms}
                  value={previewBedsInput}
                  onChange={(e) => setPreviewBedsInput(e.target.value.replace(/[^\d]/g, ""))}
                  onBlur={() => setPreviewBedsInput(String(previewBeds))}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 bg-white font-semibold"
                />
              </div>
              <div>
                <label className="font-semibold text-slate-700 block mb-1">
                  Bathrooms ({settings.minBathrooms}–{settings.maxBathrooms})
                </label>
                <input
                  type="number"
                  step={1}
                  min={settings.minBathrooms}
                  max={settings.maxBathrooms}
                  value={previewBathsInput}
                  onChange={(e) => setPreviewBathsInput(e.target.value.replace(/[^\d]/g, ""))}
                  onBlur={() => setPreviewBathsInput(String(previewBaths))}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 bg-white font-semibold"
                />
              </div>
            </div>
            <div>
              <label className="font-semibold text-slate-700 block mb-1">Standard</label>
              <select
                value={previewSvc}
                onChange={(e) => setPreviewSvc(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 bg-white"
              >
                {settings.serviceMultipliers.filter((m) => m.active).map((m) => (
                  <option key={m.key} value={m.key}>
                    {m.label} ({m.multiplier}x)
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="font-semibold text-slate-700 block mb-1">Frequency</label>
              <select
                value={previewFreq}
                onChange={(e) => setPreviewFreq(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 bg-white"
              >
                {settings.frequencyRates.filter((f) => f.active).map((f) => (
                  <option key={f.key} value={f.key}>
                    {f.label} ({settings.currencySymbol}{f.hourlyRate}/hr)
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="p-4 rounded-2xl bg-[#EAF1F8] border border-blue-200 flex items-center justify-between">
            <div>
              <div className="text-[11px] text-slate-500">Estimated Duration</div>
              <div className="text-base font-extrabold text-slate-900">~{hours} hrs</div>
            </div>
            <div className="text-right">
              <div className="text-[11px] text-slate-500">Ballpark Range</div>
              <div className="text-lg font-extrabold text-[#102B4E]">
                {settings.currencySymbol}{Math.max(0, cost - settings.rangeLowerOffset)} –{" "}
                {settings.currencySymbol}{cost + settings.rangeUpperOffset}
              </div>
            </div>
          </div>

          <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 text-[11px] text-slate-600 space-y-1.5">
            <div className="font-bold text-slate-800">How This Estimate Is Calculated</div>
            <div className="flex justify-between">
              <span>Base property time:</span>
              <span className="font-semibold">{settings.baseHours} hrs</span>
            </div>
            <div className="flex justify-between">
              <span>Extra bedrooms ({Math.max(0, previewBeds - 1)} × {settings.bedroomIncrementHours} hrs):</span>
              <span className="font-semibold">+{((previewBeds - 1) * settings.bedroomIncrementHours).toFixed(2)} hrs</span>
            </div>
            <div className="flex justify-between">
              <span>Extra bathrooms ({Math.max(0, previewBaths - 1)} × {settings.bathroomIncrementHours} hrs):</span>
              <span className="font-semibold">+{((previewBaths - 1) * settings.bathroomIncrementHours).toFixed(2)} hrs</span>
            </div>
            <div className="flex justify-between">
              <span>Cleaning standard multiplier:</span>
              <span className="font-semibold">×{mult} (min {settings.minHours} hrs)</span>
            </div>
            <div className="flex justify-between">
              <span>Rounded duration × hourly rate:</span>
              <span className="font-semibold">{hours} hrs × {settings.currencySymbol}{rate}/hr = {settings.currencySymbol}{cost}</span>
            </div>
            <div className="flex justify-between border-t border-slate-200 pt-1">
              <span>Guide range (-{settings.currencySymbol}{settings.rangeLowerOffset} / +{settings.currencySymbol}{settings.rangeUpperOffset}):</span>
              <span className="font-bold text-[#102B4E]">
                {settings.currencySymbol}{Math.max(0, cost - settings.rangeLowerOffset)} – {settings.currencySymbol}{cost + settings.rangeUpperOffset}
              </span>
            </div>
          </div>
        </div>
      </div>
    </AdminShell>
  );
}
