"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Trash2, RotateCcw, AlertTriangle, RefreshCw, CheckCircle2, AlertCircle } from "lucide-react";
import { AdminShell } from "../layouts/AdminShell";
import { adminFetch, isUnauthorizedError } from "../utils/api";
import { useAdminAuth } from "../utils/auth";
import { useAdminToast } from "../components/AdminToast";
import { formatDateTime, formatHumanResourceType } from "../utils/formatters";

interface TrashItem {
  id: string;
  recordType: "quote" | "booking" | "customer" | "conversation" | "notification" | "administrator";
  referenceCode: string;
  title: string;
  subtitle: string;
  deletedAt: string;
  deletedByName: string | null;
}

export function TrashPage() {
  const { hasPermission, admin } = useAdminAuth();
  const toast = useAdminToast();
  const [items, setItems] = useState<TrashItem[]>([]);
  const [typeFilter, setTypeFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [banner, setBanner] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const loadTrash = useCallback(async () => {
    setLoading(true);
    try {
      const qs = typeFilter ? `?type=${encodeURIComponent(typeFilter)}` : "";
      const res = await adminFetch<{ items: TrashItem[] }>(`/api/admin/trash${qs}`);
      setItems(res.items);
    } catch (err) {
      if (!isUnauthorizedError(err)) {
        setBanner({ type: "err", text: err instanceof Error ? err.message : "Failed to load Trash." });
      }
    } finally {
      setLoading(false);
    }
  }, [typeFilter]);

  useEffect(() => {
    loadTrash();
  }, [loadTrash]);

  const handleRestore = async (item: TrashItem) => {
    setBanner(null);
    try {
      const res = await adminFetch<{ message: string }>(`/api/admin/trash/${item.recordType}/${item.id}/restore`, {
        method: "POST",
      });
      const msg = res.message || "Record restored successfully.";
      setBanner({ type: "ok", text: msg });
      toast.success(msg);
      await loadTrash();
    } catch (err) {
      if (!isUnauthorizedError(err)) {
        const msg = err instanceof Error ? err.message : "Failed to restore record.";
        setBanner({ type: "err", text: msg });
        toast.error(msg);
      }
    }
  };

  const handlePermanentDelete = async (item: TrashItem) => {
    if (
      !confirm(
        `Permanently delete "${item.title}"? This action cannot be undone and the record will be removed permanently.`
      )
    ) {
      return;
    }
    setBanner(null);
    try {
      const res = await adminFetch<{ message: string }>(
        `/api/admin/trash/${item.recordType}/${item.id}/permanent`,
        { method: "DELETE" }
      );
      const msg = res.message || "Record permanently deleted.";
      setBanner({ type: "ok", text: msg });
      toast.success(msg);
      await loadTrash();
    } catch (err) {
      if (!isUnauthorizedError(err)) {
        const msg = err instanceof Error ? err.message : "Failed to permanently delete record.";
        setBanner({ type: "err", text: msg });
        toast.error(msg);
      }
    }
  };

  const canRestore = hasPermission("trash.restore");
  const canPermanentDelete = Boolean(admin?.isMainAdmin || hasPermission("trash.delete"));

  return (
    <AdminShell
      title="Trash & Deleted Records"
      subtitle="Review deleted quotes, bookings, customers, messages, notifications, and accounts. Restore items or permanently remove them."
    >
      <div className="space-y-4">
        <div className="ecs-admin-card p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-3">
            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              className="rounded-xl border border-slate-200 px-3 py-2 bg-white font-semibold"
            >
              <option value="">All Deleted Records</option>
              <option value="quote">Quote Requests</option>
              <option value="booking">Cleaning Bookings</option>
              <option value="customer">Customers</option>
              <option value="conversation">Conversations</option>
              <option value="notification">Notifications</option>
              {admin?.isMainAdmin && <option value="administrator">Administrators</option>}
            </select>
            <span className="text-slate-500">{items.length} item(s) in Trash</span>
          </div>
          <button
            type="button"
            onClick={loadTrash}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 font-semibold"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            <span>Refresh</span>
          </button>
        </div>

        {banner && (
          <div
            className={`p-3.5 rounded-xl text-xs flex items-center gap-2 border ${
              banner.type === "ok"
                ? "bg-emerald-50 border-emerald-200 text-emerald-800"
                : "bg-red-50 border-red-200 text-red-700"
            }`}
          >
            {banner.type === "ok" ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <AlertCircle className="w-4 h-4 shrink-0" />}
            <span>{banner.text}</span>
          </div>
        )}

        <div className="ecs-admin-card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold uppercase tracking-wider">
                <tr>
                  <th className="p-3.5">Type</th>
                  <th className="p-3.5">Record</th>
                  <th className="p-3.5">Deleted By</th>
                  <th className="p-3.5">Deleted At</th>
                  <th className="p-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="p-10 text-center text-slate-400">
                      <Trash2 className="w-8 h-8 mx-auto text-slate-300 mb-2" />
                      <div>{loading ? "Loading Trash..." : "Trash is empty."}</div>
                    </td>
                  </tr>
                ) : (
                  items.map((item) => (
                    <tr key={`${item.recordType}-${item.id}`} className="hover:bg-slate-50/80">
                      <td className="p-3.5">
                        <span className="px-2.5 py-1 rounded-full bg-slate-100 text-slate-700 font-semibold text-[11px]">
                          {formatHumanResourceType(item.recordType)}
                        </span>
                      </td>
                      <td className="p-3.5">
                        <div className="font-bold text-slate-900">{item.title}</div>
                        <div className="text-[11px] text-slate-500">{item.subtitle}</div>
                      </td>
                      <td className="p-3.5 text-slate-600">{item.deletedByName || "Administrator"}</td>
                      <td className="p-3.5 text-slate-500 whitespace-nowrap">{formatDateTime(item.deletedAt)}</td>
                      <td className="p-3.5 text-right space-x-2 whitespace-nowrap">
                        {canRestore && (
                          <button
                            type="button"
                            onClick={() => handleRestore(item)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#EAF1F8] text-[#102B4E] font-bold hover:bg-[#d8e8f5]"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            <span>Restore</span>
                          </button>
                        )}
                        {canPermanentDelete && (
                          <button
                            type="button"
                            onClick={() => handlePermanentDelete(item)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-red-50 text-red-700 font-bold hover:bg-red-100"
                          >
                            <AlertTriangle className="w-3.5 h-3.5" />
                            <span>Delete Permanently</span>
                          </button>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </AdminShell>
  );
}
