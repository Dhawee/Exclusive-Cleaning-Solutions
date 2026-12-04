"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  FileText,
  CalendarCheck,
  MessageSquare,
  AlertTriangle,
  Users,
  CheckCircle2,
  Clock,
  RefreshCw,
} from "lucide-react";
import { AdminShell } from "../layouts/AdminShell";
import { adminFetch } from "../utils/api";
import { formatDateTime, formatHumanAction, formatHumanResourceType } from "../utils/formatters";

interface DashboardStats {
  summary: {
    totalCustomers: number;
    totalQuotes: number;
    newQuotes: number;
    pendingQuotes: number;
    inProgressQuotes: number;
    awaitingCustomerQuotes: number;
    quotedCount: number;
    approvedQuotes: number;
    overduePendingQuotes: number;
    totalBookings: number;
    awaitingConfirmationBookings: number;
    confirmedBookings: number;
    scheduledBookings: number;
    inProgressServices: number;
    completedServices: number;
    cancelledTotal: number;
    unresolvedMessages: number;
  };
  dailyTrend: Array<{ day: string; quotes: number; bookings: number }>;
  recentActivity: Array<{
    id: string;
    action: string;
    actor_email: string | null;
    resource_type: string;
    resolved_resource_reference?: string | null;
    created_at: string;
  }>;
}

export function DashboardOverviewPage() {
  const [data, setData] = useState<DashboardStats | null>(null);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [loading, setLoading] = useState(true);

  const loadStats = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (from) qs.set("from", from);
      if (to) qs.set("to", to);
      const res = await adminFetch<DashboardStats & { success: boolean }>(
        `/api/admin/dashboard/stats?${qs.toString()}`
      );
      setData(res);
    } catch {
      // handled gracefully
    } finally {
      setLoading(false);
    }
  }, [from, to]);

  useEffect(() => {
    loadStats();
    const handler = () => loadStats();
    window.addEventListener("ecs-admin-realtime", handler);
    return () => window.removeEventListener("ecs-admin-realtime", handler);
  }, [loadStats]);

  const s = data?.summary;
  const maxTrend = Math.max(
    1,
    ...(data?.dailyTrend || []).map((d) => Math.max(d.quotes, d.bookings))
  );

  return (
    <AdminShell
      title="Business Operations Dashboard"
      subtitle="Live overview of quote requests, bookings, customer communications, and workflow progress."
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="date"
            value={from}
            onChange={(e) => setFrom(e.target.value)}
            className="px-2.5 py-1.5 rounded-xl border border-slate-200 text-xs bg-white"
            aria-label="Filter from date"
          />
          <span className="text-xs text-slate-400">to</span>
          <input
            type="date"
            value={to}
            onChange={(e) => setTo(e.target.value)}
            className="px-2.5 py-1.5 rounded-xl border border-slate-200 text-xs bg-white"
            aria-label="Filter to date"
          />
          <button
            type="button"
            onClick={loadStats}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold hover:bg-slate-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            <span>Refresh</span>
          </button>
        </div>
      }
    >
      <div className="space-y-6">
        {/* Attention Alerts */}
        {s && (s.overduePendingQuotes > 0 || s.unresolvedMessages > 0 || s.awaitingConfirmationBookings > 0) && (
          <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0" />
              <div className="text-xs text-amber-900">
                <span className="font-bold">Attention Required:</span>{" "}
                {s.overduePendingQuotes} quote(s) pending &gt; 24h • {s.unresolvedMessages} unresolved message(s) •{" "}
                {s.awaitingConfirmationBookings} booking(s) awaiting confirmation.
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Link
                href="/admin/quotes?status=new,pending"
                className="px-3 py-1.5 rounded-lg bg-amber-600 text-white text-xs font-bold hover:bg-amber-700"
              >
                Review Pending Quotes
              </Link>
              <Link
                href="/admin/communications"
                className="px-3 py-1.5 rounded-lg bg-white border border-amber-300 text-amber-900 text-xs font-bold hover:bg-amber-100"
              >
                Open Inbox
              </Link>
            </div>
          </div>
        )}

        {/* Primary KPI Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          <Link href="/admin/quotes" className="ecs-admin-card p-5 hover:border-[#28ABE3] transition-colors">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-500">Total Quote Requests</span>
              <FileText className="w-5 h-5 text-[#28ABE3]" />
            </div>
            <div className="text-3xl font-extrabold text-slate-900 mt-2">{s?.totalQuotes ?? 0}</div>
            <div className="text-xs text-slate-500 mt-2 flex flex-wrap gap-2">
              <span className="text-blue-700 font-semibold">{s?.newQuotes ?? 0} New</span> •
              <span className="text-amber-700 font-semibold">{s?.pendingQuotes ?? 0} Pending</span> •
              <span className="text-emerald-700 font-semibold">{s?.approvedQuotes ?? 0} Approved</span>
            </div>
          </Link>

          <Link href="/admin/bookings" className="ecs-admin-card p-5 hover:border-[#28ABE3] transition-colors">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-500">Cleaning Bookings</span>
              <CalendarCheck className="w-5 h-5 text-emerald-600" />
            </div>
            <div className="text-3xl font-extrabold text-slate-900 mt-2">{s?.totalBookings ?? 0}</div>
            <div className="text-xs text-slate-500 mt-2 flex flex-wrap gap-2">
              <span className="text-amber-700 font-semibold">{s?.awaitingConfirmationBookings ?? 0} Awaiting</span> •
              <span className="text-emerald-700 font-semibold">{s?.confirmedBookings ?? 0} Confirmed</span> •
              <span className="text-cyan-700 font-semibold">{s?.scheduledBookings ?? 0} Scheduled</span>
            </div>
          </Link>

          <Link href="/admin/communications" className="ecs-admin-card p-5 hover:border-[#28ABE3] transition-colors">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-500">Unresolved Messages</span>
              <MessageSquare className="w-5 h-5 text-purple-600" />
            </div>
            <div className="text-3xl font-extrabold text-slate-900 mt-2">{s?.unresolvedMessages ?? 0}</div>
            <div className="text-xs text-slate-500 mt-2">
              Email, WhatsApp &amp; Website Direct Messages
            </div>
          </Link>

          <Link href="/admin/customers" className="ecs-admin-card p-5 hover:border-[#28ABE3] transition-colors">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-500">Active Customers</span>
              <Users className="w-5 h-5 text-[#102B4E]" />
            </div>
            <div className="text-3xl font-extrabold text-slate-900 mt-2">{s?.totalCustomers ?? 0}</div>
            <div className="text-xs text-slate-500 mt-2">
              Completed Jobs: <span className="font-semibold text-emerald-700">{s?.completedServices ?? 0}</span>
            </div>
          </Link>
        </div>

        {/* Secondary Workflow Counters */}
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-3">
          {[
            { label: "In Progress Quotes", val: s?.inProgressQuotes ?? 0, icon: Clock, color: "text-violet-700" },
            { label: "Awaiting Customer", val: s?.awaitingCustomerQuotes ?? 0, icon: Clock, color: "text-orange-600" },
            { label: "Quotes Sent", val: s?.quotedCount ?? 0, icon: FileText, color: "text-cyan-700" },
            { label: "Jobs In Progress", val: s?.inProgressServices ?? 0, icon: CheckCircle2, color: "text-indigo-700" },
            { label: "Completed Jobs", val: s?.completedServices ?? 0, icon: CheckCircle2, color: "text-emerald-700" },
            { label: "Cancelled Total", val: s?.cancelledTotal ?? 0, icon: AlertTriangle, color: "text-slate-500" },
          ].map((stat) => (
            <div key={stat.label} className="ecs-admin-card p-4">
              <div className="text-[11px] font-semibold text-slate-500">{stat.label}</div>
              <div className={`text-2xl font-extrabold mt-1 ${stat.color}`}>{stat.val}</div>
            </div>
          ))}
        </div>

        {/* 14-Day Activity Chart + Recent Audit Stream */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 ecs-admin-card p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-sm font-bold text-slate-900">14-Day Quote &amp; Booking Volume</h2>
                <p className="text-xs text-slate-500">Daily enquiries vs scheduled appointments</p>
              </div>
              <div className="flex items-center gap-4 text-xs">
                <span className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-sm bg-[#102B4E]" /> Quotes
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-sm bg-[#28ABE3]" /> Bookings
                </span>
              </div>
            </div>

            <div className="h-52 flex items-end gap-2 pt-4 border-b border-slate-100">
              {(data?.dailyTrend || []).map((item) => (
                <div key={item.day} className="flex-1 flex flex-col items-center gap-1 h-full justify-end">
                  <div className="w-full flex items-end justify-center gap-1 h-40">
                    <div
                      className="w-2.5 rounded-t bg-[#102B4E] transition-all"
                      style={{ height: `${Math.max(4, (item.quotes / maxTrend) * 100)}%` }}
                      title={`${item.day}: ${item.quotes} quotes`}
                    />
                    <div
                      className="w-2.5 rounded-t bg-[#28ABE3] transition-all"
                      style={{ height: `${Math.max(4, (item.bookings / maxTrend) * 100)}%` }}
                      title={`${item.day}: ${item.bookings} bookings`}
                    />
                  </div>
                  <span className="text-[10px] text-slate-400">{item.day.slice(5)}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="lg:col-span-5 ecs-admin-card p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900">Recent Administrative Activity</h2>
              <Link href="/admin/audit-logs" className="text-xs font-semibold text-[#28ABE3] hover:underline">
                View All
              </Link>
            </div>
            <div className="space-y-2.5 max-h-60 overflow-y-auto ecs-admin-scrollbar">
              {(data?.recentActivity || []).length === 0 ? (
                <p className="text-xs text-slate-400">No recent activity yet.</p>
              ) : (
                data?.recentActivity.map((act) => (
                  <div key={act.id} className="p-2.5 rounded-xl bg-slate-50 border border-slate-100 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-slate-800">{formatHumanAction(act.action)}</span>
                      <span className="text-[11px] text-slate-400 shrink-0">{formatDateTime(act.created_at)}</span>
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      {act.actor_email || "System"} •{" "}
                      {act.resolved_resource_reference || formatHumanResourceType(act.resource_type)}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>
    </AdminShell>
  );
}
