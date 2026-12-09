"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Plus, Shield, CheckCircle2, AlertCircle } from "lucide-react";
import { AdminShell } from "../layouts/AdminShell";
import { StatusBadge } from "../components/StatusBadge";
import { RequestStatusOption } from "../types";
import { adminFetch } from "../utils/api";
import { useAdminAuth } from "../utils/auth";
import { useAdminToast } from "../components/AdminToast";

export function WorkflowsPage() {
  const { hasPermission } = useAdminAuth();
  const toast = useAdminToast();
  const canManage = hasPermission("workflows.manage_statuses");

  const [recordType, setRecordType] = useState<"quote" | "booking" | "message" | "service">("quote");
  const [statuses, setStatuses] = useState<RequestStatusOption[]>([]);
  const [banner, setBanner] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const [form, setForm] = useState({
    code: "",
    label: "",
    colorHex: "#28ABE3",
    badgeBg: "#EFF6FF",
    badgeText: "#1D4ED8",
    sortOrder: 50,
  });

  const loadStatuses = useCallback(async () => {
    const res = await adminFetch<{ statuses: RequestStatusOption[] }>(
      `/api/admin/workflows/statuses?recordType=${recordType}&includeInactive=true`
    );
    setStatuses(res.statuses);
  }, [recordType]);

  useEffect(() => {
    loadStatuses();
  }, [loadStatuses]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setBanner(null);
    try {
      await adminFetch("/api/admin/workflows/statuses", {
        method: "POST",
        body: JSON.stringify({ ...form, recordType }),
      });
      setForm({ code: "", label: "", colorHex: "#28ABE3", badgeBg: "#EFF6FF", badgeText: "#1D4ED8", sortOrder: 50 });
      setBanner({ type: "ok", text: "Custom status created." });
      toast.success("Custom status created.");
      await loadStatuses();
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to create status.";
      setBanner({ type: "err", text: msg });
      toast.error(msg);
    }
  };

  const handleToggleActive = async (st: RequestStatusOption) => {
    setBanner(null);
    try {
      await adminFetch(`/api/admin/workflows/statuses/${st.id}`, {
        method: "PATCH",
        body: JSON.stringify({ isActive: !st.is_active }),
      });
      toast.success(`Status "${st.label}" ${st.is_active ? "deactivated" : "activated"}.`);
      await loadStatuses();
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Update failed.";
      setBanner({ type: "err", text: msg });
      toast.error(msg);
    }
  };

  return (
    <AdminShell
      title="Request Statuses & Workflow Configuration"
      subtitle="Configure custom statuses, display order, badge colors, and active/inactive options per record type."
    >
      <div className="space-y-6">
        <div className="flex flex-wrap gap-2">
          {(
            [
              { key: "quote", label: "A. Free Quote Requests" },
              { key: "booking", label: "B. Cleaning Bookings" },
              { key: "message", label: "C. Direct Customer Messages" },
              { key: "service", label: "D. Service Requests & Jobs" },
            ] as const
          ).map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => setRecordType(t.key)}
              className={`px-4 py-2 rounded-xl text-xs font-bold ${
                recordType === t.key ? "bg-[#102B4E] text-white" : "bg-white border border-slate-200 text-slate-700"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {banner && (
          <div
            className={`p-3 rounded-xl text-xs flex items-center gap-2 border ${
              banner.type === "ok"
                ? "bg-emerald-50 border-emerald-200 text-emerald-800"
                : "bg-red-50 border-red-200 text-red-700"
            }`}
          >
            {banner.type === "ok" ? <CheckCircle2 className="w-4 h-4" /> : <AlertCircle className="w-4 h-4" />}
            <span>{banner.text}</span>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 ecs-admin-card overflow-hidden">
            <div className="w-full overflow-x-auto lg:overflow-x-visible ecs-admin-scrollbar">
              <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold">
                <tr>
                  <th className="px-2.5 py-2.5 xl:px-3.5 xl:py-3">Preview</th>
                  <th className="px-2.5 py-2.5 xl:px-3.5 xl:py-3">Code</th>
                  <th className="px-2.5 py-2.5 xl:px-3.5 xl:py-3 hidden sm:table-cell">Order</th>
                  <th className="px-2.5 py-2.5 xl:px-3.5 xl:py-3 hidden xl:table-cell">Protection</th>
                  <th className="px-2.5 py-2.5 xl:px-3.5 xl:py-3 text-right">State</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {statuses.map((st) => (
                  <tr key={st.id} className={!st.is_active ? "opacity-50" : ""}>
                    <td className="px-2.5 py-2.5 xl:px-3.5 xl:py-3">
                      <StatusBadge code={st.code} label={st.label} bg={st.badge_bg} text={st.badge_text} />
                    </td>
                    <td className="px-2.5 py-2.5 xl:px-3.5 xl:py-3 font-mono text-slate-600 break-all">{st.code}</td>
                    <td className="px-2.5 py-2.5 xl:px-3.5 xl:py-3 hidden sm:table-cell">{st.sort_order}</td>
                    <td className="px-2.5 py-2.5 xl:px-3.5 xl:py-3 hidden xl:table-cell">
                      {st.is_system ? (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#102B4E]">
                          <Shield className="w-3 h-3 text-[#28ABE3]" /> System Default
                        </span>
                      ) : (
                        <span className="text-[11px] text-slate-500">Custom</span>
                      )}
                    </td>
                    <td className="px-2.5 py-2.5 xl:px-3.5 xl:py-3 text-right">
                      {canManage && !st.is_system ? (
                        <button
                          type="button"
                          onClick={() => handleToggleActive(st)}
                          className={`px-3 py-1 rounded-lg font-bold ${
                            st.is_active
                              ? "bg-amber-50 text-amber-800 hover:bg-amber-100"
                              : "bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                          }`}
                        >
                          {st.is_active ? "Deactivate" : "Activate"}
                        </button>
                      ) : (
                        <span className="text-[11px] text-slate-400">Protected</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
              </table>
            </div>
          </div>

          {canManage && (
            <form onSubmit={handleCreate} className="lg:col-span-5 ecs-admin-card p-6 space-y-4 text-xs h-fit">
              <h2 className="text-sm font-bold text-slate-900">Add Custom Status Option</h2>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Display Label *</label>
                <input
                  required
                  placeholder="e.g. Site Survey Required"
                  value={form.label}
                  onChange={(e) => {
                    const label = e.target.value;
                    setForm({
                      ...form,
                      label,
                      code: label.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, ""),
                    });
                  }}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Internal Code *</label>
                <input
                  required
                  value={form.code}
                  onChange={(e) => setForm({ ...form, code: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 font-mono"
                />
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">Badge BG</label>
                  <input
                    type="color"
                    value={form.badgeBg}
                    onChange={(e) => setForm({ ...form, badgeBg: e.target.value })}
                    className="w-full h-9 rounded-lg border border-slate-200"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">Badge Text</label>
                  <input
                    type="color"
                    value={form.badgeText}
                    onChange={(e) => setForm({ ...form, badgeText: e.target.value })}
                    className="w-full h-9 rounded-lg border border-slate-200"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">Sort Order</label>
                  <input
                    type="number"
                    value={form.sortOrder}
                    onChange={(e) => setForm({ ...form, sortOrder: Number(e.target.value) })}
                    className="w-full rounded-lg border border-slate-300 px-2 py-2"
                  />
                </div>
              </div>
              <button
                type="submit"
                className="w-full inline-flex items-center justify-center gap-1.5 py-2.5 rounded-xl bg-[#102B4E] text-white font-bold"
              >
                <Plus className="w-4 h-4 text-[#28ABE3]" />
                <span>Create Custom Status</span>
              </button>
            </form>
          )}
        </div>
      </div>
    </AdminShell>
  );
}
