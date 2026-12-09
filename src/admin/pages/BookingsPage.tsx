"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Search, Plus, X, Calendar, RefreshCw, AlertCircle, CheckCircle2, Trash2, UserCheck } from "lucide-react";
import { AdminShell } from "../layouts/AdminShell";
import { ExportToolbar } from "../components/ExportToolbar";
import { InternalNotesPanel } from "../components/InternalNotesPanel";
import { StatusBadge } from "../components/StatusBadge";
import { StatusHistoryPanel } from "../components/StatusHistoryPanel";
import { InternalNoteEntry, RequestStatusOption, StatusHistoryEntry } from "../types";
import { adminFetch, isUnauthorizedError } from "../utils/api";
import { useAdminAuth } from "../utils/auth";
import { useAdminToast } from "../components/AdminToast";
import { formatCurrency, formatDateOnly, formatDateTime } from "../utils/formatters";

interface BookingRow {
  id: string;
  reference_code: string;
  quote_reference?: string | null;
  customer_id: string;
  customer_name: string;
  customer_email: string;
  customer_phone: string;
  service_type: string;
  property_address: string | null;
  postcode: string;
  scheduled_date: string;
  start_time: string;
  end_time: string;
  frequency: string;
  price_gbp: number | null;
  status: string;
  service_job_status: string;
  status_label?: string;
  status_bg?: string;
  status_text?: string;
  assigned_admin_id: string | null;
  assigned_admin_name: string | null;
  last_handled_by_name?: string | null;
  customer_notes: string | null;
}

export function BookingsPage() {
  const { hasPermission, hasAnyPermission } = useAdminAuth();
  const toast = useAdminToast();
  const [bookings, setBookings] = useState<BookingRow[]>([]);
  const [bookingStatuses, setBookingStatuses] = useState<RequestStatusOption[]>([]);
  const [serviceStatuses, setServiceStatuses] = useState<RequestStatusOption[]>([]);
  const [admins, setAdmins] = useState<Array<{ id: string; fullName: string }>>([]);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState("");
  const [viewMode, setViewMode] = useState<"active" | "completed" | "all">("active");
  const [statusFilter, setStatusFilter] = useState("");
  const [serviceStatusFilter, setServiceStatusFilter] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [sortBy, setSortBy] = useState("scheduled_date");
  const [sortOrder, setSortOrder] = useState<"asc" | "desc">("desc");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  const [activeId, setActiveId] = useState<string | null>(null);
  const [detail, setDetail] = useState<{
    booking: BookingRow;
    statusHistory: StatusHistoryEntry[];
    serviceStatusHistory: StatusHistoryEntry[];
    internalNotes: InternalNoteEntry[];
    handlers?: Array<{ id: string; admin_name: string; action_summary: string; created_at: string }>;
  } | null>(null);
  const [rescheduleDate, setRescheduleDate] = useState("");
  const [rescheduleStart, setRescheduleStart] = useState("09:00");
  const [rescheduleEnd, setRescheduleEnd] = useState("11:00");
  const [bookingStatusDraft, setBookingStatusDraft] = useState("");
  const [serviceStatusDraft, setServiceStatusDraft] = useState("");
  const [savingStatuses, setSavingStatuses] = useState(false);
  const [banner, setBanner] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const [showCreate, setShowCreate] = useState(false);
  const [createForm, setCreateForm] = useState({
    fullName: "",
    email: "",
    phone: "",
    serviceType: "Residential Cleaning",
    postcode: "",
    propertyAddress: "",
    scheduledDate: new Date().toISOString().slice(0, 10),
    startTime: "08:00",
    endTime: "10:00",
    priceGbp: "",
    status: "pending_confirmation",
    bypassAvailability: false,
    notifyCustomer: true,
    customerNotes: "",
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      qs.set("view", viewMode);
      if (search) qs.set("search", search);
      if (statusFilter) qs.set("status", statusFilter);
      if (serviceStatusFilter) qs.set("serviceJobStatus", serviceStatusFilter);
      if (fromDate) qs.set("from", fromDate);
      if (toDate) qs.set("to", toDate);
      qs.set("sortBy", sortBy);
      qs.set("sortOrder", sortOrder);

      const [bRes, bsRes, ssRes] = await Promise.all([
        adminFetch<{ bookings: BookingRow[] }>(`/api/admin/bookings?${qs.toString()}`),
        adminFetch<{ statuses: RequestStatusOption[] }>(`/api/admin/workflows/statuses?recordType=booking`),
        adminFetch<{ statuses: RequestStatusOption[] }>(`/api/admin/workflows/statuses?recordType=service`),
      ]);
      setBookings(bRes.bookings);
      setBookingStatuses(bsRes.statuses);
      setServiceStatuses(ssRes.statuses);
    } catch (err) {
      if (!isUnauthorizedError(err)) {
        setBanner({ type: "err", text: err instanceof Error ? err.message : "Failed to load bookings." });
      }
    } finally {
      setLoading(false);
    }
  }, [viewMode, search, statusFilter, serviceStatusFilter, fromDate, toDate, sortBy, sortOrder]);

  const loadDetail = useCallback(async (id: string) => {
    try {
      const res = await adminFetch<{
        booking: BookingRow;
        statusHistory: StatusHistoryEntry[];
        serviceStatusHistory: StatusHistoryEntry[];
        internalNotes: InternalNoteEntry[];
        handlers?: Array<{ id: string; admin_name: string; action_summary: string; created_at: string }>;
      }>(`/api/admin/bookings/${id}`);
      setDetail(res);
      setBookingStatusDraft(res.booking.status);
      setServiceStatusDraft(res.booking.service_job_status);
      setRescheduleDate(String(res.booking.scheduled_date).slice(0, 10));
      setRescheduleStart(String(res.booking.start_time).slice(0, 5));
      setRescheduleEnd(String(res.booking.end_time).slice(0, 5));
    } catch (err) {
      if (!isUnauthorizedError(err)) {
        setActiveId(null);
        setDetail(null);
        setBanner({
          type: "err",
          text:
            err instanceof Error
              ? `${err.message} (It may have been moved to Trash or removed.)`
              : "Booking could not be found.",
        });
      }
    }
  }, []);

  useEffect(() => {
    if (typeof window !== "undefined") {
      const idParam = new URLSearchParams(window.location.search).get("id");
      if (idParam) setActiveId(idParam);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    if (activeId) loadDetail(activeId);
  }, [activeId, loadDetail]);

  const hasUnsavedBookingStatuses = Boolean(
    detail &&
      (bookingStatusDraft !== detail.booking.status ||
        serviceStatusDraft !== detail.booking.service_job_status)
  );

  useEffect(() => {
    if (!hasUnsavedBookingStatuses) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [hasUnsavedBookingStatuses]);

  const handleSaveBookingStatuses = async () => {
    if (!activeId || !detail) return;
    setSavingStatuses(true);
    setBanner(null);
    try {
      if (bookingStatusDraft && bookingStatusDraft !== detail.booking.status) {
        await adminFetch(`/api/admin/bookings/${activeId}/status`, {
          method: "PATCH",
          body: JSON.stringify({ recordType: "booking", status: bookingStatusDraft, notifyCustomer: true }),
        });
      }
      if (serviceStatusDraft && serviceStatusDraft !== detail.booking.service_job_status) {
        await adminFetch(`/api/admin/bookings/${activeId}/status`, {
          method: "PATCH",
          body: JSON.stringify({ recordType: "service", status: serviceStatusDraft, notifyCustomer: false }),
        });
      }
      setBanner({ type: "ok", text: "Booking and job statuses saved and synchronized." });
      toast.success("Booking and job statuses saved and synchronized.");
      await Promise.all([loadDetail(activeId), loadData()]);
    } catch (err) {
      if (!isUnauthorizedError(err)) {
        const msg = err instanceof Error ? err.message : "Failed to save statuses.";
        setBanner({ type: "err", text: msg });
        toast.error(msg);
      }
    } finally {
      setSavingStatuses(false);
    }
  };

  const handleStatusUpdate = async (recordType: "booking" | "service", status: string) => {
    if (!activeId) return;
    setBanner(null);
    try {
      await adminFetch(`/api/admin/bookings/${activeId}/status`, {
        method: "PATCH",
        body: JSON.stringify({ recordType, status, notifyCustomer: recordType === "booking" }),
      });
      const msg = `Updated ${recordType} status to ${status.replace(/_/g, " ")}.`;
      setBanner({ type: "ok", text: msg });
      toast.success(msg);
      await Promise.all([loadDetail(activeId), loadData()]);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Update failed.";
      setBanner({ type: "err", text: msg });
      toast.error(msg);
    }
  };

  const handleReschedule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeId) return;
    setBanner(null);
    try {
      await adminFetch(`/api/admin/bookings/${activeId}/reschedule`, {
        method: "POST",
        body: JSON.stringify({
          scheduledDate: rescheduleDate,
          startTime: rescheduleStart,
          endTime: rescheduleEnd,
          notifyCustomer: true,
        }),
      });
      setBanner({ type: "ok", text: "Booking rescheduled and customer notified." });
      toast.success("Booking rescheduled and customer notified.");
      await Promise.all([loadDetail(activeId), loadData()]);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Reschedule failed.";
      setBanner({ type: "err", text: msg });
      toast.error(msg);
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await adminFetch("/api/admin/bookings", {
        method: "POST",
        body: JSON.stringify({
          ...createForm,
          priceGbp: createForm.priceGbp ? Number(createForm.priceGbp) : undefined,
        }),
      });
      setShowCreate(false);
      toast.success("Cleaning booking created.");
      await loadData();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to create booking");
    }
  };

  const filterParams = {
    search: search || undefined,
    status: statusFilter || undefined,
    serviceJobStatus: serviceStatusFilter || undefined,
    from: fromDate || undefined,
    to: toDate || undefined,
    sortBy,
    sortOrder,
  };

  return (
    <AdminShell
      title="Cleaning Bookings & Service Jobs"
      subtitle="Schedule appointments, prevent slot conflicts, manage reschedules, and track job completion."
      actions={
        <div className="flex flex-wrap items-center gap-2">
          {hasAnyPermission("bookings.export", "reports.export") && (
            <ExportToolbar
              dataset="bookings"
              filters={filterParams}
              selectedIds={selectedIds.length > 0 ? selectedIds : undefined}
              label={selectedIds.length > 0 ? `Export (${selectedIds.length})` : "Export View"}
            />
          )}
          {hasPermission("bookings.create") && (
            <button
              type="button"
              onClick={() => setShowCreate(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#102B4E] text-white text-xs font-bold hover:bg-[#0B203B]"
            >
              <Plus className="w-4 h-4 text-[#28ABE3]" />
              <span>New Booking</span>
            </button>
          )}
        </div>
      }
    >
      <div className="space-y-4">
        {/* View Tabs: Active vs Completed vs All */}
        <div className="flex flex-wrap items-center gap-2">
          {(
            [
              { key: "active", label: "Active & Scheduled Bookings" },
              { key: "completed", label: "Completed Jobs" },
              { key: "all", label: "All Bookings" },
            ] as const
          ).map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => setViewMode(t.key)}
              className={`px-4 py-2 rounded-xl text-xs font-bold transition-colors ${
                viewMode === t.key
                  ? "bg-[#102B4E] text-white"
                  : "bg-white border border-slate-200 text-slate-700 hover:bg-slate-50"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {banner && !activeId && (
          <div
            className={`p-3 rounded-xl text-xs flex items-center gap-2 border ${
              banner.type === "ok"
                ? "bg-emerald-50 border-emerald-200 text-emerald-800"
                : "bg-red-50 border-red-200 text-red-700"
            }`}
          >
            {banner.type === "ok" ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <AlertCircle className="w-4 h-4 shrink-0" />}
            <span>{banner.text}</span>
          </div>
        )}

        <div className="ecs-admin-card p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 text-xs">
          <div className="relative lg:col-span-2">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search customer, postcode, BK ref, service..."
              className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200"
            />
          </div>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-xl border border-slate-200 px-3 py-2 bg-white"
          >
            <option value="">All Booking Statuses</option>
            {bookingStatuses.map((s) => (
              <option key={s.code} value={s.code}>
                {s.label}
              </option>
            ))}
          </select>

          <select
            value={serviceStatusFilter}
            onChange={(e) => setServiceStatusFilter(e.target.value)}
            className="rounded-xl border border-slate-200 px-3 py-2 bg-white"
          >
            <option value="">All Service Job Statuses</option>
            {serviceStatuses.map((s) => (
              <option key={s.code} value={s.code}>
                {s.label}
              </option>
            ))}
          </select>

          <div className="flex items-center gap-1">
            <input
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-2 py-2 bg-white"
            />
            <input
              type="date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-2 py-2 bg-white"
            />
          </div>

          <div className="flex items-center gap-1">
            <select
              value={`${sortBy}:${sortOrder}`}
              onChange={(e) => {
                const [c, o] = e.target.value.split(":");
                setSortBy(c);
                setSortOrder(o as "asc" | "desc");
              }}
              className="w-full rounded-xl border border-slate-200 px-2.5 py-2 bg-white"
            >
              <option value="scheduled_date:desc">Latest Scheduled Date</option>
              <option value="scheduled_date:asc">Earliest Scheduled Date</option>
              <option value="created_at:desc">Recently Booked</option>
              <option value="customer_name:asc">Customer A–Z</option>
            </select>
            <button
              type="button"
              onClick={loadData}
              className="p-2 rounded-xl border border-slate-200 hover:bg-slate-50"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
            </button>
          </div>
        </div>

        <div className="ecs-admin-card overflow-hidden">
          <div className="w-full overflow-x-auto lg:overflow-x-visible ecs-admin-scrollbar">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold uppercase tracking-wider">
                <tr>
                  <th className="px-2.5 py-2.5 xl:px-3 xl:py-3 w-8">
                    <input
                      type="checkbox"
                      checked={bookings.length > 0 && selectedIds.length === bookings.length}
                      onChange={(e) => setSelectedIds(e.target.checked ? bookings.map((b) => b.id) : [])}
                    />
                  </th>
                  <th className="px-2.5 py-2.5 xl:px-3 xl:py-3">Ref</th>
                  <th className="px-2.5 py-2.5 xl:px-3 xl:py-3">Customer</th>
                  <th className="px-2.5 py-2.5 xl:px-3 xl:py-3 hidden lg:table-cell">Service &amp; Address</th>
                  <th className="px-2.5 py-2.5 xl:px-3 xl:py-3">Schedule</th>
                  <th className="px-2.5 py-2.5 xl:px-3 xl:py-3">Status</th>
                  <th className="px-2.5 py-2.5 xl:px-3 xl:py-3 hidden 2xl:table-cell">Job Status</th>
                  <th className="px-2.5 py-2.5 xl:px-3 xl:py-3 hidden md:table-cell">Price</th>
                  <th className="px-2.5 py-2.5 xl:px-3 xl:py-3 text-right">Manage</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {bookings.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="p-8 text-center text-slate-400">
                      {loading ? "Loading bookings..." : "No bookings found in this view."}
                    </td>
                  </tr>
                ) : (
                  bookings.map((b) => (
                    <tr key={b.id} className="hover:bg-slate-50/80">
                      <td className="px-2.5 py-2.5 xl:px-3 xl:py-3">
                        <input
                          type="checkbox"
                          checked={selectedIds.includes(b.id)}
                          onChange={() =>
                            setSelectedIds((prev) =>
                              prev.includes(b.id) ? prev.filter((x) => x !== b.id) : [...prev, b.id]
                            )
                          }
                        />
                      </td>
                      <td className="px-2.5 py-2.5 xl:px-3 xl:py-3 lg:whitespace-nowrap">
                        <div className="font-mono font-bold text-[#102B4E]">{b.reference_code}</div>
                        {b.quote_reference && (
                          <div className="font-mono text-[10px] text-slate-500">From: {b.quote_reference}</div>
                        )}
                      </td>
                      <td className="px-2.5 py-2.5 xl:px-3 xl:py-3 min-w-0">
                        <div className="font-bold text-slate-900 break-words">{b.customer_name}</div>
                        <div className="text-[11px] text-slate-500">{b.customer_phone}</div>
                        <div className="text-[11px] text-slate-600 lg:hidden mt-0.5 break-words">
                          {b.service_type} • {b.postcode}
                        </div>
                      </td>
                      <td className="px-2.5 py-2.5 xl:px-3 xl:py-3 hidden lg:table-cell min-w-0">
                        <div className="font-semibold text-slate-800 break-words">{b.service_type}</div>
                        <div className="text-[11px] text-slate-500 break-words">
                          {b.postcode} {b.property_address ? `• ${b.property_address}` : ""}
                        </div>
                      </td>
                      <td className="px-2.5 py-2.5 xl:px-3 xl:py-3 lg:whitespace-nowrap">
                        <div className="font-bold text-slate-900">{formatDateOnly(b.scheduled_date)}</div>
                        <div className="text-[11px] text-[#28ABE3] font-semibold">
                          {String(b.start_time).slice(0, 5)} – {String(b.end_time).slice(0, 5)}
                        </div>
                      </td>
                      <td className="px-2.5 py-2.5 xl:px-3 xl:py-3">
                        <div className="flex flex-col gap-1 items-start">
                          <StatusBadge code={b.status} statuses={bookingStatuses} />
                          <div className="2xl:hidden">
                            <StatusBadge code={b.service_job_status} statuses={serviceStatuses} />
                          </div>
                        </div>
                      </td>
                      <td className="px-2.5 py-2.5 xl:px-3 xl:py-3 hidden 2xl:table-cell">
                        <StatusBadge code={b.service_job_status} statuses={serviceStatuses} />
                      </td>
                      <td className="px-2.5 py-2.5 xl:px-3 xl:py-3 hidden md:table-cell font-semibold whitespace-nowrap">{formatCurrency(b.price_gbp)}</td>
                      <td className="px-2.5 py-2.5 xl:px-3 xl:py-3 text-right">
                        <button
                          type="button"
                          onClick={() => setActiveId(b.id)}
                          className="px-3 py-1.5 rounded-lg bg-[#EAF1F8] text-[#102B4E] font-bold hover:bg-[#d8e8f5]"
                        >
                          Open
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Booking Detail Drawer */}
      {activeId && detail && (
        <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/50">
          <div className="w-full max-w-2xl bg-white h-full overflow-y-auto ecs-admin-scrollbar p-6 space-y-6 shadow-2xl">
            <div className="flex items-start justify-between border-b border-slate-200 pb-4">
              <div>
                <div className="font-mono text-xs font-bold text-[#28ABE3]">
                  {detail.booking.reference_code}
                  {detail.booking.quote_reference ? ` • Original Quote: ${detail.booking.quote_reference}` : ""}
                </div>
                <h2 className="text-lg font-extrabold text-slate-900">{detail.booking.customer_name}</h2>
                <p className="text-xs text-slate-500">
                  {detail.booking.service_type} • {detail.booking.postcode}
                </p>
              </div>
              <div className="flex items-center gap-2">
                {hasAnyPermission("bookings.export", "reports.export") && (
                  <ExportToolbar dataset="bookings" recordId={detail.booking.id} label="Record" />
                )}
                {hasPermission("bookings.delete") && (
                  <button
                    type="button"
                    onClick={async () => {
                      if (!confirm(`Move booking ${detail.booking.reference_code} to Trash?`)) return;
                      await adminFetch(`/api/admin/bookings/${detail.booking.id}`, { method: "DELETE" });
                      setActiveId(null);
                      setDetail(null);
                      await loadData();
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-red-50 text-red-700 text-xs font-bold hover:bg-red-100"
                    title="Move to Trash"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Delete</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    if (
                      hasUnsavedBookingStatuses &&
                      !confirm("You have unsaved status changes. Discard changes and close?")
                    ) {
                      return;
                    }
                    setActiveId(null);
                    setDetail(null);
                  }}
                  className="p-2 rounded-xl hover:bg-slate-100"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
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

            {/* Collaborative Handling History */}
            <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 text-xs space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-slate-700">
                  <UserCheck className="w-4 h-4 text-[#28ABE3]" />
                  <span>
                    Last attended by:{" "}
                    <strong className="text-slate-900">
                      {detail.booking.last_handled_by_name || detail.booking.assigned_admin_name || "Not yet attended"}
                    </strong>
                  </span>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    const res = await adminFetch<{ message: string }>(`/api/admin/bookings/${detail.booking.id}/attend`, {
                      method: "POST",
                    });
                    setBanner({ type: "ok", text: res.message });
                    await Promise.all([loadDetail(detail.booking.id), loadData()]);
                  }}
                  className="px-2.5 py-1 rounded-lg bg-[#EAF1F8] text-[#102B4E] font-bold hover:bg-[#d8e8f5]"
                >
                  Log Myself as Attending
                </button>
              </div>
              {detail.booking.status !== "confirmed" && detail.booking.status !== "completed" && (
                <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-200">
                  <span className="text-[11px] text-slate-600">
                    Booking is currently <strong>{detail.booking.status.replace(/_/g, " ")}</strong> until customer confirms.
                  </span>
                  <button
                    type="button"
                    onClick={() => handleStatusUpdate("booking", "confirmed")}
                    className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white font-bold hover:bg-emerald-700"
                  >
                    Mark Customer Confirmed
                  </button>
                </div>
              )}
              {detail.handlers && detail.handlers.length > 0 && (
                <div className="max-h-24 overflow-y-auto ecs-admin-scrollbar space-y-1 pt-1.5 border-t border-slate-200">
                  {detail.handlers.map((h) => (
                    <div key={h.id} className="text-[11px] text-slate-600 flex justify-between gap-2">
                      <span>
                        <strong>{h.admin_name}</strong> — {h.action_summary}
                      </span>
                      <span className="text-slate-400 shrink-0">{formatDateTime(h.created_at)}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="p-4 rounded-2xl border border-slate-200 text-xs space-y-3">
              <div className="flex items-center justify-between">
                <span className="font-bold text-slate-800">Booking &amp; Job Status</span>
                {hasUnsavedBookingStatuses && (
                  <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-bold">
                    Unsaved Changes
                  </span>
                )}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Booking Status</label>
                  <select
                    value={bookingStatusDraft || detail.booking.status}
                    onChange={(e) => setBookingStatusDraft(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-2.5 py-2 bg-white"
                  >
                    {bookingStatuses.map((s) => (
                      <option key={s.code} value={s.code}>
                        {s.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Service Job Status</label>
                  <select
                    value={serviceStatusDraft || detail.booking.service_job_status}
                    onChange={(e) => setServiceStatusDraft(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-2.5 py-2 bg-white"
                  >
                    {serviceStatuses.map((s) => (
                      <option key={s.code} value={s.code}>
                        {s.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="flex items-center justify-end gap-2">
                {hasUnsavedBookingStatuses && (
                  <button
                    type="button"
                    onClick={() => {
                      setBookingStatusDraft(detail.booking.status);
                      setServiceStatusDraft(detail.booking.service_job_status);
                    }}
                    className="px-3 py-1.5 rounded-xl border border-slate-300 bg-white text-slate-700 font-semibold hover:bg-slate-50"
                  >
                    Discard
                  </button>
                )}
                <button
                  type="button"
                  disabled={!hasUnsavedBookingStatuses || savingStatuses}
                  onClick={handleSaveBookingStatuses}
                  className="px-4 py-1.5 rounded-xl bg-[#102B4E] text-white font-bold hover:bg-[#0B203B] disabled:opacity-40"
                >
                  {savingStatuses ? "Saving..." : "Save Status"}
                </button>
              </div>
            </div>

            {hasPermission("bookings.reschedule") && (
              <form onSubmit={handleReschedule} className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3 text-xs">
                <div className="font-bold text-slate-800 flex items-center gap-1.5">
                  <Calendar className="w-4 h-4 text-[#28ABE3]" />
                  <span>Reschedule Appointment</span>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <input
                    type="date"
                    required
                    value={rescheduleDate}
                    onChange={(e) => setRescheduleDate(e.target.value)}
                    className="rounded-xl border border-slate-300 px-3 py-2 bg-white"
                  />
                  <input
                    type="time"
                    required
                    value={rescheduleStart}
                    onChange={(e) => setRescheduleStart(e.target.value)}
                    className="rounded-xl border border-slate-300 px-3 py-2 bg-white"
                  />
                  <input
                    type="time"
                    required
                    value={rescheduleEnd}
                    onChange={(e) => setRescheduleEnd(e.target.value)}
                    className="rounded-xl border border-slate-300 px-3 py-2 bg-white"
                  />
                </div>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-[#102B4E] text-white font-bold hover:bg-[#0B203B]"
                >
                  Save New Schedule &amp; Notify Customer
                </button>
              </form>
            )}

            <InternalNotesPanel
              recordType="booking"
              recordId={detail.booking.id}
              customerId={detail.booking.customer_id}
              notes={detail.internalNotes}
              onAdded={() => loadDetail(detail.booking.id)}
            />

            <StatusHistoryPanel history={detail.statusHistory} />
          </div>
        </div>
      )}

      {/* Create Booking Modal */}
      {showCreate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50">
          <form
            onSubmit={handleCreate}
            className="w-full max-w-lg bg-white rounded-3xl p-6 space-y-4 shadow-2xl max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h2 className="text-base font-extrabold text-slate-900">Create Cleaning Booking</h2>
              <button type="button" onClick={() => setShowCreate(false)}>
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <input
                required
                placeholder="Customer Full Name *"
                value={createForm.fullName}
                onChange={(e) => setCreateForm({ ...createForm, fullName: e.target.value })}
                className="sm:col-span-2 rounded-xl border border-slate-300 px-3 py-2"
              />
              <input
                type="email"
                required
                placeholder="Email *"
                value={createForm.email}
                onChange={(e) => setCreateForm({ ...createForm, email: e.target.value })}
                className="rounded-xl border border-slate-300 px-3 py-2"
              />
              <input
                required
                placeholder="Phone *"
                value={createForm.phone}
                onChange={(e) => setCreateForm({ ...createForm, phone: e.target.value })}
                className="rounded-xl border border-slate-300 px-3 py-2"
              />
              <select
                value={createForm.serviceType}
                onChange={(e) => setCreateForm({ ...createForm, serviceType: e.target.value })}
                className="rounded-xl border border-slate-300 px-3 py-2 bg-white"
              >
                <option>Residential Cleaning</option>
                <option>Commercial Cleaning</option>
                <option>Deep Cleaning</option>
                <option>End-of-Tenancy / Moving Cleaning</option>
                <option>Airbnb / Short-Term Rental Cleaning</option>
                <option>Carpet Cleaning</option>
                <option>Oven Cleaning</option>
                <option>Ironing Services</option>
              </select>
              <input
                required
                placeholder="Postcode *"
                value={createForm.postcode}
                onChange={(e) => setCreateForm({ ...createForm, postcode: e.target.value })}
                className="rounded-xl border border-slate-300 px-3 py-2 uppercase"
              />
              <input
                placeholder="Street Address"
                value={createForm.propertyAddress}
                onChange={(e) => setCreateForm({ ...createForm, propertyAddress: e.target.value })}
                className="sm:col-span-2 rounded-xl border border-slate-300 px-3 py-2"
              />
              <input
                type="date"
                required
                value={createForm.scheduledDate}
                onChange={(e) => setCreateForm({ ...createForm, scheduledDate: e.target.value })}
                className="rounded-xl border border-slate-300 px-3 py-2"
              />
              <div className="flex gap-2">
                <input
                  type="time"
                  required
                  value={createForm.startTime}
                  onChange={(e) => setCreateForm({ ...createForm, startTime: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 px-2 py-2"
                />
                <input
                  type="time"
                  required
                  value={createForm.endTime}
                  onChange={(e) => setCreateForm({ ...createForm, endTime: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 px-2 py-2"
                />
              </div>
              <input
                type="number"
                step="0.01"
                placeholder="Price (£)"
                value={createForm.priceGbp}
                onChange={(e) => setCreateForm({ ...createForm, priceGbp: e.target.value })}
                className="rounded-xl border border-slate-300 px-3 py-2"
              />
              <select
                value={createForm.status}
                onChange={(e) => setCreateForm({ ...createForm, status: e.target.value })}
                className="rounded-xl border border-slate-300 px-3 py-2 bg-white"
              >
                <option value="confirmed">Confirmed</option>
                <option value="scheduled">Scheduled</option>
                <option value="pending_confirmation">Pending Confirmation</option>
              </select>
              <label className="sm:col-span-2 inline-flex items-center gap-2 text-slate-600">
                <input
                  type="checkbox"
                  checked={createForm.bypassAvailability}
                  onChange={(e) => setCreateForm({ ...createForm, bypassAvailability: e.target.checked })}
                />
                <span>Override availability rules (exceptional admin booking)</span>
              </label>
              <label className="sm:col-span-2 inline-flex items-center gap-2 text-slate-600">
                <input
                  type="checkbox"
                  checked={createForm.notifyCustomer}
                  onChange={(e) => setCreateForm({ ...createForm, notifyCustomer: e.target.checked })}
                />
                <span>Send email confirmation to customer</span>
              </label>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowCreate(false)}
                className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold"
              >
                Cancel
              </button>
              <button type="submit" className="px-5 py-2 rounded-xl bg-[#102B4E] text-white text-xs font-bold">
                Create Booking
              </button>
            </div>
          </form>
        </div>
      )}
    </AdminShell>
  );
}
