"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Bell, CheckCheck, Check, Trash2, AlertCircle, CheckCircle2 } from "lucide-react";
import { AdminShell } from "../layouts/AdminShell";
import { AdminNotification } from "../types";
import { adminFetch, isUnauthorizedError } from "../utils/api";
import { useAdminAuth } from "../utils/auth";
import { useAdminToast } from "../components/AdminToast";
import { formatDateTime, formatHumanAction } from "../utils/formatters";

export function NotificationsPage() {
  const { setUnreadNotifications, hasPermission } = useAdminAuth();
  const toast = useAdminToast();
  const [notifications, setNotifications] = useState<AdminNotification[]>([]);
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [banner, setBanner] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const loadNotifications = useCallback(async () => {
    try {
      const res = await adminFetch<{ notifications: AdminNotification[]; unreadCount: number }>(
        `/api/admin/notifications?unreadOnly=${unreadOnly}`
      );
      setNotifications(res.notifications);
      setUnreadNotifications(res.unreadCount);
    } catch (err) {
      if (!isUnauthorizedError(err)) {
        setBanner({ type: "err", text: err instanceof Error ? err.message : "Failed to load notifications." });
      }
    }
  }, [unreadOnly, setUnreadNotifications]);

  useEffect(() => {
    loadNotifications();
    const onRealtime = () => loadNotifications();
    window.addEventListener("ecs-admin-realtime", onRealtime);
    return () => window.removeEventListener("ecs-admin-realtime", onRealtime);
  }, [loadNotifications]);

  const markRead = async (id: string) => {
    setBusyId(id);
    setBanner(null);
    try {
      await adminFetch(`/api/admin/notifications/${id}/read`, { method: "POST" });
      toast.success("Notification marked as read.");
      await loadNotifications();
    } catch (err) {
      if (!isUnauthorizedError(err)) {
        const msg = err instanceof Error ? err.message : "This notification is no longer available.";
        setBanner({ type: "err", text: msg });
        toast.error(msg);
        await loadNotifications();
      }
    } finally {
      setBusyId(null);
    }
  };

  const markAllRead = async () => {
    setBanner(null);
    try {
      await adminFetch(`/api/admin/notifications/read-all`, { method: "POST" });
      setBanner({ type: "ok", text: "All notifications marked as read." });
      toast.success("All notifications marked as read.");
      await loadNotifications();
    } catch (err) {
      if (!isUnauthorizedError(err)) {
        const msg = err instanceof Error ? err.message : "Failed to mark all as read.";
        setBanner({ type: "err", text: msg });
        toast.error(msg);
      }
    }
  };

  const deleteNotification = async (id: string) => {
    setBusyId(id);
    setBanner(null);
    try {
      await adminFetch(`/api/admin/notifications/${id}`, { method: "DELETE" });
      setNotifications((prev) => prev.filter((item) => item.id !== id));
      setBanner({ type: "ok", text: "Notification moved to Trash." });
      toast.success("Notification moved to Trash.");
      await loadNotifications();
    } catch (err) {
      if (!isUnauthorizedError(err)) {
        const msg = err instanceof Error ? err.message : "Notification could not be found or was already removed.";
        setBanner({ type: "err", text: msg });
        toast.error(msg);
        await loadNotifications();
      }
    } finally {
      setBusyId(null);
    }
  };

  return (
    <AdminShell
      title="Notifications & Alerts"
      subtitle="Actionable alerts for incoming customer enquiries, messages, calls, and assigned tasks."
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setUnreadOnly(!unreadOnly)}
            className={`px-3 py-2 rounded-xl text-xs font-semibold border ${
              unreadOnly ? "bg-[#102B4E] text-white border-[#102B4E]" : "bg-white border-slate-200 text-slate-700"
            }`}
          >
            {unreadOnly ? "Showing Unread Only" : "Show Unread Only"}
          </button>
          <button
            type="button"
            onClick={markAllRead}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#EAF1F8] text-[#102B4E] text-xs font-bold hover:bg-[#d8e8f5]"
          >
            <CheckCheck className="w-4 h-4" />
            <span>Mark All Read</span>
          </button>
        </div>
      }
    >
      <div className="space-y-4">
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

        <div className="ecs-admin-card divide-y divide-slate-100">
          {notifications.length === 0 ? (
            <div className="p-10 text-center text-xs text-slate-400 space-y-2">
              <Bell className="w-8 h-8 mx-auto text-slate-300" />
              <p>No notifications to display.</p>
            </div>
          ) : (
            notifications.map((n) => (
              <div
                key={n.id}
                className={`p-4 flex flex-col sm:flex-row sm:items-start justify-between gap-3 text-xs ${
                  n.is_read ? "bg-white" : "bg-blue-50/40"
                }`}
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    {!n.is_read && <span className="w-2 h-2 rounded-full bg-[#28ABE3] shrink-0" />}
                    <span className="font-bold text-slate-900 break-words">{n.title}</span>
                    <span className="text-[10px] px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 font-semibold">
                      {formatHumanAction(n.type)}
                    </span>
                  </div>
                  <p className="text-slate-600 break-words">{n.body}</p>
                  <div className="text-[11px] text-slate-400">{formatDateTime(n.created_at)}</div>
                </div>
                <div className="shrink-0 flex items-center gap-2">
                  {!n.is_read && (
                    <button
                      type="button"
                      disabled={busyId === n.id}
                      onClick={() => markRead(n.id)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 font-semibold disabled:opacity-50"
                    >
                      <Check className="w-3.5 h-3.5 text-emerald-600" />
                      <span>Mark Read</span>
                    </button>
                  )}
                  {hasPermission("notifications.manage") && (
                    <button
                      type="button"
                      disabled={busyId === n.id}
                      onClick={() => deleteNotification(n.id)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-red-50 text-red-700 hover:bg-red-100 font-semibold disabled:opacity-50"
                      title="Move notification to Trash"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Delete</span>
                    </button>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </AdminShell>
  );
}
