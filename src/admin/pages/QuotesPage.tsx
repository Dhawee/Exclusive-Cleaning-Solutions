"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Search,
  Plus,
  Send,
  UserCheck,
  X,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  Trash2,
  Edit3,
  Save,
  RotateCcw,
} from "lucide-react";
import { AdminShell } from "../layouts/AdminShell";
import { ExportToolbar } from "../components/ExportToolbar";
import { InternalNotesPanel } from "../components/InternalNotesPanel";
import { StatusBadge } from "../components/StatusBadge";
import { StatusHistoryPanel } from "../components/StatusHistoryPanel";
import { InternalNoteEntry, RequestStatusOption, StatusHistoryEntry } from "../types";
import { adminFetch, isUnauthorizedError } from "../utils/api";
import { useAdminAuth } from "../utils/auth";
import { useAdminToast } from "../components/AdminToast";
import { buildDefaultMessageTemplate, formatCurrency, formatDateOnly, formatDateTime, formatHumanAction, renderMessageTemplate } from "../utils/formatters";

interface MessageTemplateItem {
  id: string;
  category: string;
  name: string;
  subject_template: string | null;
  body_template: string;
}

interface QuoteRow {
  id: string;
  reference_code: string;
  customer_id: string;
  customer_name: string;
  customer_email: string;
  customer_phone: string;
  service_type: string;
  property_type: string | null;
  postcode: string;
  preferred_date: string | null;
  preferred_time_slot: string | null;
  frequency: string | null;
  property_size: string | null;
  additional_details: string | null;
  quoted_amount_gbp: number | null;
  status: string;
  status_label?: string;
  status_bg?: string;
  status_text?: string;
  assigned_admin_id: string | null;
  assigned_admin_name: string | null;
  last_handled_by_name?: string | null;
  last_handled_at?: string | null;
  created_at: string;
  updated_at: string;
}

interface HandlerEntry {
  id: string;
  admin_name: string;
  action_summary: string;
  created_at: string;
}

export function QuotesPage() {
  const { admin, hasPermission, hasAnyPermission } = useAdminAuth();
  const toast = useAdminToast();
  const [quotes, setQuotes] = useState<QuoteRow[]>([]);
  const [statuses, setStatuses] = useState<RequestStatusOption[]>([]);
  const [templates, setTemplates] = useState<MessageTemplateItem[]>([]);
  const [selectedTemplateId, setSelectedTemplateId] = useState("");
  const [loading, setLoading] = useState(true);

  // Filters & sorting
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [assignedFilter, setAssignedFilter] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [sortBy, setSortBy] = useState("created_at");
  const [sortOrder, setSortOrder] = useState<"asc" | "desc">("desc");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  // Detail Drawer
  const [activeQuoteId, setActiveQuoteId] = useState<string | null>(null);
  const [detail, setDetail] = useState<{
    quote: QuoteRow;
    statusHistory: StatusHistoryEntry[];
    internalNotes: InternalNoteEntry[];
    handlers?: HandlerEntry[];
    linkedBookings?: Array<{
      id: string;
      reference_code: string;
      scheduled_date: string;
      start_time: string;
      end_time: string;
      status: string;
    }>;
  } | null>(null);
  const [editingDetails, setEditingDetails] = useState(false);
  const [savingDetails, setSavingDetails] = useState(false);
  const [editDraft, setEditDraft] = useState({
    serviceType: "",
    propertyType: "",
    postcode: "",
    preferredDate: "",
    preferredTimeSlot: "",
    frequency: "",
    propertySize: "",
    quotedAmountGbp: "",
    additionalDetails: "",
  });
  const [convertDate, setConvertDate] = useState(new Date().toISOString().slice(0, 10));
  const [convertStart, setConvertStart] = useState("09:00");
  const [convertEnd, setConvertEnd] = useState("11:00");
  const [convertStatus, setConvertStatus] = useState<"pending_confirmation" | "new_booking" | "scheduled">("pending_confirmation");
  const [replyText, setReplyText] = useState("");
  const [replyAmount, setReplyAmount] = useState("");
  const [statusDraft, setStatusDraft] = useState("");
  const [statusReason, setStatusReason] = useState("");
  const [notifyOnStatus, setNotifyOnStatus] = useState(true);
  const [savingStatus, setSavingStatus] = useState(false);
  const [actionBanner, setActionBanner] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  // New Quote Modal
  const [showCreate, setShowCreate] = useState(false);
  const [newForm, setNewForm] = useState({
    fullName: "",
    email: "",
    phone: "",
    serviceType: "Residential Cleaning",
    postcode: "",
    preferredDate: "",
    frequency: "Weekly",
    propertySize: "",
    quotedAmountGbp: "",
    additionalDetails: "",
    notifyCustomer: true,
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (search) qs.set("search", search);
      if (statusFilter) qs.set("status", statusFilter);
      if (assignedFilter) qs.set("assignedAdminId", assignedFilter);
      if (fromDate) qs.set("from", fromDate);
      if (toDate) qs.set("to", toDate);
      qs.set("sortBy", sortBy);
      qs.set("sortOrder", sortOrder);

      const [qRes, sRes, tRes] = await Promise.all([
        adminFetch<{ quotes: QuoteRow[] }>(`/api/admin/quotes?${qs.toString()}`),
        adminFetch<{ statuses: RequestStatusOption[] }>(`/api/admin/workflows/statuses?recordType=quote`),
        adminFetch<{ templates: MessageTemplateItem[] }>(`/api/admin/communications/templates`).catch(() => ({
          templates: [],
        })),
      ]);
      setQuotes(qRes.quotes);
      setStatuses(sRes.statuses);
      setTemplates(tRes.templates || []);
    } catch (err) {
      if (!isUnauthorizedError(err)) {
        setActionBanner({ type: "err", text: err instanceof Error ? err.message : "Failed to load quote requests." });
      }
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter, assignedFilter, fromDate, toDate, sortBy, sortOrder]);

  const syncEditDraftFromQuote = useCallback((q: QuoteRow) => {
    setEditDraft({
      serviceType: q.service_type || "",
      propertyType: q.property_type || "",
      postcode: q.postcode || "",
      preferredDate: q.preferred_date ? String(q.preferred_date).slice(0, 10) : "",
      preferredTimeSlot: q.preferred_time_slot || "",
      frequency: q.frequency || "",
      propertySize: q.property_size || "",
      quotedAmountGbp: q.quoted_amount_gbp !== null && q.quoted_amount_gbp !== undefined ? String(q.quoted_amount_gbp) : "",
      additionalDetails: q.additional_details || "",
    });
  }, []);

  const loadDetail = useCallback(async (id: string, preserveReply = false) => {
    try {
      const res = await adminFetch<{
        quote: QuoteRow;
        statusHistory: StatusHistoryEntry[];
        internalNotes: InternalNoteEntry[];
        handlers?: HandlerEntry[];
        linkedBookings?: Array<{
          id: string;
          reference_code: string;
          scheduled_date: string;
          start_time: string;
          end_time: string;
          status: string;
        }>;
      }>(`/api/admin/quotes/${id}`);
      setDetail(res);
      syncEditDraftFromQuote(res.quote);
      setStatusDraft(res.quote.status);
      setStatusReason("");
      setEditingDetails(false);
      setSelectedTemplateId("");
      if (res.quote.preferred_date) {
        setConvertDate(String(res.quote.preferred_date).slice(0, 10));
      }
      if (!preserveReply) {
        setReplyText(
          buildDefaultMessageTemplate({
            customerName: res.quote.customer_name,
            referenceCode: res.quote.reference_code,
            serviceType: res.quote.service_type,
            adminName: admin?.fullName,
          })
        );
      }
    } catch (err) {
      if (!isUnauthorizedError(err)) {
        setActiveQuoteId(null);
        setDetail(null);
        setActionBanner({
          type: "err",
          text:
            err instanceof Error
              ? `${err.message} (It may have been moved to Trash or removed.)`
              : "Quote request could not be found.",
        });
      }
    }
  }, [admin?.fullName, syncEditDraftFromQuote]);

  useEffect(() => {
    if (typeof window !== "undefined") {
      const idParam = new URLSearchParams(window.location.search).get("id");
      if (idParam) setActiveQuoteId(idParam);
    }
  }, []);

  const hasUnsavedStatusChanges = Boolean(
    detail && (statusDraft !== detail.quote.status || statusReason.trim().length > 0)
  );

  const hasUnsavedEditChanges = Boolean(
    editingDetails &&
      detail &&
      (editDraft.serviceType !== (detail.quote.service_type || "") ||
        editDraft.propertyType !== (detail.quote.property_type || "") ||
        editDraft.postcode !== (detail.quote.postcode || "") ||
        editDraft.preferredDate !== (detail.quote.preferred_date ? String(detail.quote.preferred_date).slice(0, 10) : "") ||
        editDraft.preferredTimeSlot !== (detail.quote.preferred_time_slot || "") ||
        editDraft.frequency !== (detail.quote.frequency || "") ||
        editDraft.propertySize !== (detail.quote.property_size || "") ||
        editDraft.quotedAmountGbp !==
          (detail.quote.quoted_amount_gbp !== null && detail.quote.quoted_amount_gbp !== undefined
            ? String(detail.quote.quoted_amount_gbp)
            : "") ||
        editDraft.additionalDetails !== (detail.quote.additional_details || ""))
  );

  useEffect(() => {
    if (!hasUnsavedEditChanges && !hasUnsavedStatusChanges) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [hasUnsavedEditChanges, hasUnsavedStatusChanges]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    if (activeQuoteId) loadDetail(activeQuoteId);
  }, [activeQuoteId, loadDetail]);

  const handleSaveStatus = async () => {
    if (!activeQuoteId || !statusDraft) return;
    setSavingStatus(true);
    setActionBanner(null);
    try {
      await adminFetch(`/api/admin/quotes/${activeQuoteId}/status`, {
        method: "PATCH",
        body: JSON.stringify({
          status: statusDraft,
          reasonNote: statusReason || undefined,
          notifyCustomer: notifyOnStatus,
        }),
      });
      setStatusReason("");
      const msg = `Quote status saved as ${formatHumanAction(statusDraft)}.`;
      setActionBanner({ type: "ok", text: msg });
      toast.success(msg);
      await Promise.all([loadDetail(activeQuoteId, true), loadData()]);
    } catch (err) {
      if (!isUnauthorizedError(err)) {
        const msg = err instanceof Error ? err.message : "Status update failed.";
        setActionBanner({ type: "err", text: msg });
        toast.error(msg);
      }
    } finally {
      setSavingStatus(false);
    }
  };

  const handleDiscardStatus = () => {
    if (detail) setStatusDraft(detail.quote.status);
    setStatusReason("");
  };

  const handleAttendQuote = async () => {
    if (!activeQuoteId) return;
    setActionBanner(null);
    try {
      const res = await adminFetch<{ message: string }>(`/api/admin/quotes/${activeQuoteId}/attend`, {
        method: "POST",
        body: JSON.stringify({ actionSummary: "Attended to customer request" }),
      });
      setActionBanner({ type: "ok", text: res.message });
      toast.success(res.message);
      await Promise.all([loadDetail(activeQuoteId, true), loadData()]);
    } catch (err) {
      if (!isUnauthorizedError(err)) {
        const msg = err instanceof Error ? err.message : "Could not record attendance.";
        setActionBanner({ type: "err", text: msg });
        toast.error(msg);
      }
    }
  };

  const handleSaveDetails = async () => {
    if (!activeQuoteId) return;
    setSavingDetails(true);
    setActionBanner(null);
    try {
      await adminFetch(`/api/admin/quotes/${activeQuoteId}`, {
        method: "PATCH",
        body: JSON.stringify({
          serviceType: editDraft.serviceType,
          propertyType: editDraft.propertyType || null,
          postcode: editDraft.postcode,
          preferredDate: editDraft.preferredDate || null,
          preferredTimeSlot: editDraft.preferredTimeSlot || null,
          frequency: editDraft.frequency || null,
          propertySize: editDraft.propertySize || null,
          quotedAmountGbp: editDraft.quotedAmountGbp ? Number(editDraft.quotedAmountGbp) : null,
          additionalDetails: editDraft.additionalDetails || null,
        }),
      });
      setActionBanner({ type: "ok", text: "Customer request changes saved." });
      toast.success("Customer request changes saved.");
      setEditingDetails(false);
      await Promise.all([loadDetail(activeQuoteId, true), loadData()]);
    } catch (err) {
      if (!isUnauthorizedError(err)) {
        const msg = err instanceof Error ? err.message : "Failed to save changes.";
        setActionBanner({ type: "err", text: msg });
        toast.error(msg);
      }
    } finally {
      setSavingDetails(false);
    }
  };

  const handleDiscardDetails = () => {
    if (detail) {
      syncEditDraftFromQuote(detail.quote);
    }
    setEditingDetails(false);
  };

  const handleDeleteQuote = async (id: string, refCode: string) => {
    if (!confirm(`Move quote request ${refCode} to Trash? You can restore it later from the Trash section.`)) {
      return;
    }
    setActionBanner(null);
    try {
      await adminFetch(`/api/admin/quotes/${id}`, { method: "DELETE" });
      toast.success(`Quote request ${refCode} moved to Trash.`);
      setActiveQuoteId(null);
      setDetail(null);
      setEditingDetails(false);
      await loadData();
    } catch (err) {
      if (!isUnauthorizedError(err)) {
        const msg = err instanceof Error ? err.message : "Failed to delete quote request.";
        setActionBanner({ type: "err", text: msg });
        toast.error(msg);
      }
    }
  };

  const handleSendReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeQuoteId || !replyText.trim()) return;
    setActionBanner(null);
    try {
      const res = await adminFetch<{ emailSent: boolean; deliveryMode?: "resend" | "local"; emailError?: string }>(
        `/api/admin/quotes/${activeQuoteId}/respond`,
        {
          method: "POST",
          body: JSON.stringify({
            bodyText: replyText,
            quotedAmountGbp: replyAmount ? Number(replyAmount) : undefined,
          }),
        }
      );
      const msg = res.emailSent
        ? res.deliveryMode === "local"
          ? "Email reply saved and recorded in the local outbox."
          : "Email reply sent to customer and saved."
        : `Saved in database, delivery note: ${res.emailError || "Unable to deliver"}`;
      setActionBanner({ type: res.emailSent ? "ok" : "err", text: msg });
      if (res.emailSent) toast.success(msg);
      else toast.error(msg);
      await Promise.all([loadDetail(activeQuoteId, false), loadData()]);
    } catch (err) {
      if (!isUnauthorizedError(err)) {
        const msg = err instanceof Error ? err.message : "Failed to send response.";
        setActionBanner({ type: "err", text: msg });
        toast.error(msg);
      }
    }
  };

  const handleCreateQuote = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await adminFetch("/api/admin/quotes", {
        method: "POST",
        body: JSON.stringify({
          ...newForm,
          quotedAmountGbp: newForm.quotedAmountGbp ? Number(newForm.quotedAmountGbp) : undefined,
        }),
      });
      setShowCreate(false);
      setNewForm({
        fullName: "",
        email: "",
        phone: "",
        serviceType: "Residential Cleaning",
        postcode: "",
        preferredDate: "",
        frequency: "Weekly",
        propertySize: "",
        quotedAmountGbp: "",
        additionalDetails: "",
        notifyCustomer: true,
      });
      toast.success("Quote request created.");
      await loadData();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to create quote");
    }
  };

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const filterParams = {
    search: search || undefined,
    status: statusFilter || undefined,
    assignedAdminId: assignedFilter || undefined,
    from: fromDate || undefined,
    to: toDate || undefined,
    sortBy,
    sortOrder,
  };

  return (
    <AdminShell
      title="Quote Requests & Enquiries"
      subtitle="Manage incoming customer quote requests, assign owners, send quotes, and track status history."
      actions={
        <div className="flex flex-wrap items-center gap-2">
          {hasAnyPermission("quotes.export", "reports.export") && (
            <ExportToolbar
              dataset="quotes"
              filters={filterParams}
              selectedIds={selectedIds.length > 0 ? selectedIds : undefined}
              label={selectedIds.length > 0 ? `Export Selected (${selectedIds.length})` : "Export View"}
            />
          )}
          {hasPermission("quotes.create") && (
            <button
              type="button"
              onClick={() => setShowCreate(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#102B4E] text-white text-xs font-bold hover:bg-[#0B203B]"
            >
              <Plus className="w-4 h-4 text-[#28ABE3]" />
              <span>Book / Create Quote</span>
            </button>
          )}
        </div>
      }
    >
      <div className="space-y-4">
        {/* Filter Bar */}
        <div className="ecs-admin-card p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 text-xs">
          <div className="relative lg:col-span-2">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, email, phone, postcode, ECS ref..."
              className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 focus:outline-none focus:border-[#102B4E]"
            />
          </div>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-xl border border-slate-200 px-3 py-2 bg-white"
          >
            <option value="">All Statuses</option>
            {statuses.map((st) => (
              <option key={st.code} value={st.code}>
                {st.label}
              </option>
            ))}
          </select>

          <select
            value={assignedFilter}
            onChange={(e) => setAssignedFilter(e.target.value)}
            className="rounded-xl border border-slate-200 px-3 py-2 bg-white"
            aria-label="Filter by handler"
          >
            <option value="">All Requests</option>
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
                const [col, ord] = e.target.value.split(":");
                setSortBy(col);
                setSortOrder(ord as "asc" | "desc");
              }}
              className="w-full rounded-xl border border-slate-200 px-2.5 py-2 bg-white"
            >
              <option value="created_at:desc">Newest First</option>
              <option value="created_at:asc">Oldest First</option>
              <option value="updated_at:desc">Recently Updated</option>
              <option value="customer_name:asc">Customer A–Z</option>
              <option value="status:asc">Status</option>
            </select>
            <button
              type="button"
              onClick={loadData}
              className="p-2 rounded-xl border border-slate-200 hover:bg-slate-50"
              title="Refresh"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
            </button>
          </div>
        </div>

        {actionBanner && !activeQuoteId && (
          <div
            className={`p-3.5 rounded-xl text-xs flex items-center gap-2 border ${
              actionBanner.type === "ok"
                ? "bg-emerald-50 border-emerald-200 text-emerald-800"
                : "bg-red-50 border-red-200 text-red-700"
            }`}
          >
            {actionBanner.type === "ok" ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0" />
            )}
            <span>{actionBanner.text}</span>
          </div>
        )}

        {/* Quotes Table */}
        <div className="ecs-admin-card overflow-hidden">
          <div className="w-full overflow-x-auto lg:overflow-x-visible ecs-admin-scrollbar">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold uppercase tracking-wider">
                <tr>
                  <th className="px-2.5 py-2.5 xl:px-3 xl:py-3 w-8">
                    <input
                      type="checkbox"
                      checked={quotes.length > 0 && selectedIds.length === quotes.length}
                      onChange={(e) => setSelectedIds(e.target.checked ? quotes.map((q) => q.id) : [])}
                    />
                  </th>
                  <th className="px-2.5 py-2.5 xl:px-3 xl:py-3">Ref</th>
                  <th className="px-2.5 py-2.5 xl:px-3 xl:py-3">Customer</th>
                  <th className="px-2.5 py-2.5 xl:px-3 xl:py-3 hidden md:table-cell">Service &amp; Postcode</th>
                  <th className="px-2.5 py-2.5 xl:px-3 xl:py-3">Status</th>
                  <th className="px-2.5 py-2.5 xl:px-3 xl:py-3 hidden 2xl:table-cell">Attended By</th>
                  <th className="px-2.5 py-2.5 xl:px-3 xl:py-3 hidden lg:table-cell">Quoted</th>
                  <th className="px-2.5 py-2.5 xl:px-3 xl:py-3 hidden 2xl:table-cell">Received</th>
                  <th className="px-2.5 py-2.5 xl:px-3 xl:py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {quotes.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="p-8 text-center text-slate-400">
                      {loading ? "Loading quote requests..." : "No quote requests match your current filters."}
                    </td>
                  </tr>
                ) : (
                  quotes.map((q) => (
                    <tr key={q.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="px-2.5 py-2.5 xl:px-3 xl:py-3">
                        <input
                          type="checkbox"
                          checked={selectedIds.includes(q.id)}
                          onChange={() => toggleSelect(q.id)}
                        />
                      </td>
                      <td className="px-2.5 py-2.5 xl:px-3 xl:py-3 font-mono font-bold text-[#102B4E] lg:whitespace-nowrap">{q.reference_code}</td>
                      <td className="px-2.5 py-2.5 xl:px-3 xl:py-3 min-w-0">
                        <div className="font-bold text-slate-900 break-words">{q.customer_name}</div>
                        <div className="text-[11px] text-slate-500 break-all">{q.customer_email}</div>
                        <div className="text-[11px] text-slate-500">{q.customer_phone}</div>
                        <div className="text-[11px] text-slate-600 md:hidden mt-0.5">
                          {q.service_type} • {q.postcode}
                        </div>
                        <div className="text-[11px] text-slate-400 2xl:hidden mt-0.5">
                          {formatDateTime(q.created_at)}
                        </div>
                      </td>
                      <td className="px-2.5 py-2.5 xl:px-3 xl:py-3 hidden md:table-cell min-w-0">
                        <div className="font-semibold text-slate-800 break-words">{q.service_type}</div>
                        <div className="text-[11px] text-slate-500">
                          {q.postcode} {q.frequency ? `• ${q.frequency}` : ""}
                        </div>
                      </td>
                      <td className="px-2.5 py-2.5 xl:px-3 xl:py-3">
                        <StatusBadge
                          code={q.status}
                          label={q.status_label}
                          bg={q.status_bg}
                          text={q.status_text}
                          statuses={statuses}
                        />
                      </td>
                      <td className="px-2.5 py-2.5 xl:px-3 xl:py-3 hidden 2xl:table-cell text-slate-600">
                        {q.last_handled_by_name || q.assigned_admin_name || "Not yet attended"}
                      </td>
                      <td className="px-2.5 py-2.5 xl:px-3 xl:py-3 hidden lg:table-cell font-semibold text-slate-800 whitespace-nowrap">
                        {formatCurrency(q.quoted_amount_gbp)}
                      </td>
                      <td className="px-2.5 py-2.5 xl:px-3 xl:py-3 hidden 2xl:table-cell text-slate-500 whitespace-nowrap">{formatDateTime(q.created_at)}</td>
                      <td className="px-2.5 py-2.5 xl:px-3 xl:py-3 text-right">
                        <button
                          type="button"
                          onClick={() => setActiveQuoteId(q.id)}
                          className="px-3 py-1.5 rounded-lg bg-[#EAF1F8] text-[#102B4E] font-bold hover:bg-[#d8e8f5]"
                        >
                          Manage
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

      {/* Quote Detail Drawer */}
      {activeQuoteId && detail && (
        <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/50">
          <div className="w-full max-w-2xl bg-white h-full overflow-y-auto ecs-admin-scrollbar p-6 space-y-6 shadow-2xl">
            <div className="flex items-start justify-between border-b border-slate-200 pb-4">
              <div>
                <div className="font-mono text-xs font-bold text-[#28ABE3]">{detail.quote.reference_code}</div>
                <h2 className="text-lg font-extrabold text-slate-900">{detail.quote.customer_name}</h2>
                <p className="text-xs text-slate-500">
                  {detail.quote.customer_email} • {detail.quote.customer_phone}
                </p>
              </div>
              <div className="flex items-center gap-2">
                {hasAnyPermission("quotes.export", "reports.export") && (
                  <ExportToolbar dataset="quotes" recordId={detail.quote.id} label="Record" />
                )}
                {hasPermission("quotes.delete") && (
                  <button
                    type="button"
                    onClick={() => handleDeleteQuote(detail.quote.id, detail.quote.reference_code)}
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
                      (hasUnsavedEditChanges || hasUnsavedStatusChanges) &&
                      !confirm("You have unsaved changes. Discard unsaved edits and close?")
                    ) {
                      return;
                    }
                    setEditingDetails(false);
                    setStatusReason("");
                    setActiveQuoteId(null);
                    setDetail(null);
                  }}
                  className="p-2 rounded-xl hover:bg-slate-100"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {actionBanner && (
              <div
                className={`p-3 rounded-xl text-xs flex items-center gap-2 border ${
                  actionBanner.type === "ok"
                    ? "bg-emerald-50 border-emerald-200 text-emerald-800"
                    : "bg-red-50 border-red-200 text-red-700"
                }`}
              >
                {actionBanner.type === "ok" ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                ) : (
                  <AlertCircle className="w-4 h-4 shrink-0" />
                )}
                <span>{actionBanner.text}</span>
              </div>
            )}

            {/* Summary & Editable Request Details (Save / Discard Pattern) */}
            <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200 text-xs space-y-3">
              <div className="flex items-center justify-between">
                <div className="font-bold text-slate-800 flex items-center gap-2">
                  <span>Request Details</span>
                  {hasUnsavedEditChanges && (
                    <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-bold">
                      Unsaved Changes
                    </span>
                  )}
                </div>
                {hasPermission("quotes.edit") && !editingDetails && (
                  <button
                    type="button"
                    onClick={() => setEditingDetails(true)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-slate-300 text-[#102B4E] font-bold hover:bg-slate-100"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    <span>Edit Details</span>
                  </button>
                )}
              </div>

              {editingDetails ? (
                <div className="space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-[11px] text-slate-500 mb-1">Service Type</label>
                      <input
                        type="text"
                        value={editDraft.serviceType}
                        onChange={(e) => setEditDraft({ ...editDraft, serviceType: e.target.value })}
                        className="w-full rounded-xl border border-slate-300 px-3 py-1.5 bg-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-500 mb-1">Postcode</label>
                      <input
                        type="text"
                        value={editDraft.postcode}
                        onChange={(e) => setEditDraft({ ...editDraft, postcode: e.target.value })}
                        className="w-full rounded-xl border border-slate-300 px-3 py-1.5 bg-white uppercase"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-500 mb-1">Property Type</label>
                      <input
                        type="text"
                        value={editDraft.propertyType}
                        onChange={(e) => setEditDraft({ ...editDraft, propertyType: e.target.value })}
                        className="w-full rounded-xl border border-slate-300 px-3 py-1.5 bg-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-500 mb-1">Property Size</label>
                      <input
                        type="text"
                        value={editDraft.propertySize}
                        onChange={(e) => setEditDraft({ ...editDraft, propertySize: e.target.value })}
                        className="w-full rounded-xl border border-slate-300 px-3 py-1.5 bg-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-500 mb-1">Preferred Date</label>
                      <input
                        type="date"
                        value={editDraft.preferredDate}
                        onChange={(e) => setEditDraft({ ...editDraft, preferredDate: e.target.value })}
                        className="w-full rounded-xl border border-slate-300 px-3 py-1.5 bg-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-500 mb-1">Frequency</label>
                      <input
                        type="text"
                        value={editDraft.frequency}
                        onChange={(e) => setEditDraft({ ...editDraft, frequency: e.target.value })}
                        className="w-full rounded-xl border border-slate-300 px-3 py-1.5 bg-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-500 mb-1">Quoted Amount (£)</label>
                      <input
                        type="number"
                        step="0.01"
                        value={editDraft.quotedAmountGbp}
                        onChange={(e) => setEditDraft({ ...editDraft, quotedAmountGbp: e.target.value })}
                        className="w-full rounded-xl border border-slate-300 px-3 py-1.5 bg-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-500 mb-1">Preferred Time Slot</label>
                      <input
                        type="text"
                        value={editDraft.preferredTimeSlot}
                        onChange={(e) => setEditDraft({ ...editDraft, preferredTimeSlot: e.target.value })}
                        className="w-full rounded-xl border border-slate-300 px-3 py-1.5 bg-white"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-500 mb-1">Customer Notes / Scope</label>
                    <textarea
                      rows={3}
                      value={editDraft.additionalDetails}
                      onChange={(e) => setEditDraft({ ...editDraft, additionalDetails: e.target.value })}
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 bg-white"
                    />
                  </div>
                  <div className="flex items-center justify-end gap-2 pt-1">
                    <button
                      type="button"
                      onClick={handleDiscardDetails}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-slate-300 bg-white text-slate-700 font-semibold hover:bg-slate-100"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Discard Changes</span>
                    </button>
                    <button
                      type="button"
                      disabled={savingDetails}
                      onClick={handleSaveDetails}
                      className="inline-flex items-center gap-1 px-4 py-1.5 rounded-xl bg-[#102B4E] text-white font-bold hover:bg-[#0B203B] disabled:opacity-50"
                    >
                      <Save className="w-3.5 h-3.5 text-[#28ABE3]" />
                      <span>{savingDetails ? "Saving..." : "Save Changes"}</span>
                    </button>
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-3">
                  <div><span className="text-slate-500">Service:</span> <strong>{detail.quote.service_type}</strong></div>
                  <div><span className="text-slate-500">Postcode:</span> <strong>{detail.quote.postcode}</strong></div>
                  <div><span className="text-slate-500">Property Type:</span> <strong>{detail.quote.property_type || "—"}</strong></div>
                  <div><span className="text-slate-500">Property Size:</span> <strong>{detail.quote.property_size || "—"}</strong></div>
                  <div><span className="text-slate-500">Preferred Date:</span> <strong>{formatDateOnly(detail.quote.preferred_date)}</strong></div>
                  <div><span className="text-slate-500">Frequency:</span> <strong>{detail.quote.frequency || "—"}</strong></div>
                  <div><span className="text-slate-500">Quoted Amount:</span> <strong>{formatCurrency(detail.quote.quoted_amount_gbp)}</strong></div>
                  <div><span className="text-slate-500">Time Slot:</span> <strong>{detail.quote.preferred_time_slot || "—"}</strong></div>
                  {detail.quote.additional_details && (
                    <div className="col-span-2 pt-2 border-t border-slate-200">
                      <span className="text-slate-500 block mb-1">Customer Notes:</span>
                      <p className="text-slate-800 whitespace-pre-wrap">{detail.quote.additional_details}</p>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Status & Assignment Controls */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-4 rounded-2xl border border-slate-200">
              <div className="space-y-2 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <label className="font-bold text-slate-700 block">Request Status</label>
                  {hasUnsavedStatusChanges && (
                    <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-bold">
                      Unsaved Change
                    </span>
                  )}
                </div>
                <select
                  disabled={!hasAnyPermission("quotes.status", "workflows.status")}
                  value={statusDraft || detail.quote.status}
                  onChange={(e) => setStatusDraft(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 bg-white font-semibold"
                >
                  {statuses.map((st) => (
                    <option key={st.code} value={st.code}>
                      {st.label}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  value={statusReason}
                  onChange={(e) => setStatusReason(e.target.value)}
                  placeholder="Optional reason note for status change"
                  className="w-full rounded-xl border border-slate-200 px-3 py-1.5"
                />
                <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-600">
                  <input
                    type="checkbox"
                    checked={notifyOnStatus}
                    onChange={(e) => setNotifyOnStatus(e.target.checked)}
                  />
                  <span>Notify customer by email on status change</span>
                </label>
                {hasAnyPermission("quotes.status", "workflows.status") && (
                  <div className="flex items-center justify-end gap-2 pt-1">
                    {hasUnsavedStatusChanges && (
                      <button
                        type="button"
                        onClick={handleDiscardStatus}
                        className="px-3 py-1.5 rounded-xl border border-slate-300 bg-white text-slate-700 font-semibold hover:bg-slate-50"
                      >
                        Discard
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={!hasUnsavedStatusChanges || savingStatus}
                      onClick={handleSaveStatus}
                      className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-xl bg-[#102B4E] text-white font-bold hover:bg-[#0B203B] disabled:opacity-40"
                    >
                      <Save className="w-3.5 h-3.5 text-[#28ABE3]" />
                      <span>{savingStatus ? "Saving..." : "Save Status"}</span>
                    </button>
                  </div>
                )}
              </div>

              <div className="space-y-2 text-xs">
                <label className="font-bold text-slate-700 flex items-center gap-1">
                  <UserCheck className="w-3.5 h-3.5 text-[#28ABE3]" />
                  <span>Attended By (Collaborative Handling)</span>
                </label>
                <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-600">
                      Last attended:{" "}
                      <strong className="text-slate-900">
                        {detail.quote.last_handled_by_name || detail.quote.assigned_admin_name || "Not yet attended"}
                      </strong>
                    </span>
                    <button
                      type="button"
                      onClick={handleAttendQuote}
                      className="px-2.5 py-1 rounded-lg bg-[#EAF1F8] text-[#102B4E] font-bold hover:bg-[#d8e8f5]"
                    >
                      Log Myself
                    </button>
                  </div>
                  {detail.handlers && detail.handlers.length > 0 && (
                    <div className="max-h-24 overflow-y-auto ecs-admin-scrollbar space-y-1 pt-1 border-t border-slate-200">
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
              </div>
            </div>

            {/* Reply Directly to Customer */}
            {hasPermission("quotes.respond") && (
              <form onSubmit={handleSendReply} className="space-y-3 p-4 rounded-2xl border border-blue-200 bg-blue-50/40">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-[#102B4E]">
                    Send Quote / Email Reply to Customer
                  </h3>
                  <div className="flex items-center gap-2 text-xs">
                    <span className="text-slate-600">Quoted (£):</span>
                    <input
                      type="number"
                      step="0.01"
                      value={replyAmount}
                      onChange={(e) => setReplyAmount(e.target.value)}
                      placeholder="e.g. 120.00"
                      className="w-24 rounded-lg border border-slate-300 px-2 py-1 bg-white"
                    />
                  </div>
                </div>
                {templates.length > 0 && (
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <label className="font-semibold text-slate-700">Message Template:</label>
                    {admin?.isMainAdmin && (
                      <a
                        href="/admin/communications?templates=1"
                        className="text-[11px] font-bold text-[#102B4E] hover:text-[#28ABE3] hover:underline ml-auto"
                      >
                        Manage Templates
                      </a>
                    )}
                    <select
                      value={selectedTemplateId}
                      onChange={(e) => {
                        const tid = e.target.value;
                        setSelectedTemplateId(tid);
                        if (!tid) {
                          setReplyText("");
                          return;
                        }
                        const tpl = templates.find((t) => t.id === tid);
                        if (tpl) {
                          setReplyText(
                            renderMessageTemplate(tpl.body_template, {
                              customerName: detail.quote.customer_name,
                              referenceCode: detail.quote.reference_code,
                              serviceType: detail.quote.service_type,
                              quotedAmount: replyAmount || detail.quote.quoted_amount_gbp,
                              preferredDate: detail.quote.preferred_date,
                              adminName: admin?.fullName,
                            })
                          );
                        }
                      }}
                      className="flex-1 min-w-[200px] rounded-xl border border-slate-300 px-3 py-1.5 bg-white"
                    >
                      <option value="">No template (write custom message)</option>
                      {templates.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.name}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
                <textarea
                  rows={4}
                  required
                  value={replyText}
                  onChange={(e) => setReplyText(e.target.value)}
                  placeholder={`Write your reply to ${detail.quote.customer_email}...`}
                  className="w-full rounded-xl border border-slate-300 bg-white p-3 text-xs focus:outline-none focus:border-[#102B4E]"
                />
                  <button
                    type="button"
                    onClick={() =>
                      setReplyText(
                        buildDefaultMessageTemplate({
                          customerName: detail.quote.customer_name,
                          referenceCode: detail.quote.reference_code,
                          serviceType: detail.quote.service_type,
                          adminName: admin?.fullName,
                        })
                      )
                    }
                    className="px-3 py-2 rounded-xl border border-slate-300 bg-white text-slate-700 text-xs font-semibold hover:bg-slate-50 mr-2"
                  >
                    Insert Default Template
                  </button>
                  <button
                    type="submit"
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#102B4E] text-white text-xs font-bold hover:bg-[#0B203B]"
                  >
                    <Send className="w-3.5 h-3.5 text-[#28ABE3]" />
                    <span>Send Email Reply</span>
                  </button>
              </form>
            )}

            <InternalNotesPanel
              recordType="quote"
              recordId={detail.quote.id}
              customerId={detail.quote.customer_id}
              notes={detail.internalNotes}
              onAdded={() => loadDetail(detail.quote.id)}
            />

            {/* Convert Quote to Booking & Linked Bookings */}
            <div className="p-4 rounded-2xl border border-slate-200 bg-slate-50 space-y-3 text-xs">
              <div className="font-bold text-slate-800">
                Linked Bookings ({detail.linkedBookings?.length || 0})
              </div>
              {detail.linkedBookings && detail.linkedBookings.length > 0 && (
                <div className="space-y-1.5">
                  {detail.linkedBookings.map((lb) => (
                    <div key={lb.id} className="flex items-center justify-between bg-white p-2.5 rounded-xl border border-slate-200">
                      <span>
                        <strong className="font-mono text-[#102B4E]">{lb.reference_code}</strong> •{" "}
                        {formatDateOnly(lb.scheduled_date)} ({String(lb.start_time).slice(0, 5)}–{String(lb.end_time).slice(0, 5)})
                      </span>
                      <StatusBadge code={lb.status} />
                    </div>
                  ))}
                </div>
              )}
              {hasPermission("bookings.create") && (
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    setActionBanner(null);
                    try {
                      const res = await adminFetch<{ booking: { reference_code: string } }>(
                        `/api/admin/quotes/${detail.quote.id}/convert-to-booking`,
                        {
                          method: "POST",
                          body: JSON.stringify({
                            scheduledDate: convertDate,
                            startTime: convertStart,
                            endTime: convertEnd,
                            initialStatus: convertStatus,
                          }),
                        }
                      );
                      setActionBanner({
                        type: "ok",
                        text: `Scheduled Linked Booking ${res.booking.reference_code} (awaiting customer confirmation, preserving ${detail.quote.reference_code}).`,
                      });
                      await Promise.all([loadDetail(detail.quote.id), loadData()]);
                    } catch (err) {
                      setActionBanner({
                        type: "err",
                        text: err instanceof Error ? err.message : "Conversion failed.",
                      });
                    }
                  }}
                  className="pt-2 border-t border-slate-200 space-y-2"
                >
                  <div className="font-semibold text-slate-700">Schedule Linked Booking (Awaiting Customer Confirmation)</div>
                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                    <input
                      type="date"
                      required
                      value={convertDate}
                      onChange={(e) => setConvertDate(e.target.value)}
                      className="rounded-lg border border-slate-300 px-2 py-1.5 bg-white"
                    />
                    <input
                      type="time"
                      required
                      value={convertStart}
                      onChange={(e) => setConvertStart(e.target.value)}
                      className="rounded-lg border border-slate-300 px-2 py-1.5 bg-white"
                    />
                    <input
                      type="time"
                      required
                      value={convertEnd}
                      onChange={(e) => setConvertEnd(e.target.value)}
                      className="rounded-lg border border-slate-300 px-2 py-1.5 bg-white"
                    />
                    <select
                      value={convertStatus}
                      onChange={(e) => setConvertStatus(e.target.value as "pending_confirmation" | "new_booking" | "scheduled")}
                      className="rounded-lg border border-slate-300 px-2 py-1.5 bg-white"
                    >
                      <option value="pending_confirmation">Pending Confirmation</option>
                      <option value="scheduled">Scheduled (Unconfirmed)</option>
                      <option value="new_booking">New Booking</option>
                    </select>
                  </div>
                  <button
                    type="submit"
                    className="px-3.5 py-1.5 rounded-lg bg-emerald-600 text-white font-bold hover:bg-emerald-700"
                  >
                    Create Linked Booking
                  </button>
                </form>
              )}
            </div>

            <StatusHistoryPanel history={detail.statusHistory} />
          </div>
        </div>
      )}

      {/* Create Quote Modal */}
      {showCreate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50">
          <form
            onSubmit={handleCreateQuote}
            className="w-full max-w-lg bg-white rounded-3xl p-6 space-y-4 shadow-2xl max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h2 className="text-base font-extrabold text-slate-900">Create Quote Request on Behalf of Customer</h2>
              <button type="button" onClick={() => setShowCreate(false)}>
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <input
                required
                placeholder="Customer Full Name *"
                value={newForm.fullName}
                onChange={(e) => setNewForm({ ...newForm, fullName: e.target.value })}
                className="sm:col-span-2 rounded-xl border border-slate-300 px-3 py-2"
              />
              <input
                type="email"
                required
                placeholder="Email Address *"
                value={newForm.email}
                onChange={(e) => setNewForm({ ...newForm, email: e.target.value })}
                className="rounded-xl border border-slate-300 px-3 py-2"
              />
              <input
                required
                placeholder="Phone Number *"
                value={newForm.phone}
                onChange={(e) => setNewForm({ ...newForm, phone: e.target.value })}
                className="rounded-xl border border-slate-300 px-3 py-2"
              />
              <select
                value={newForm.serviceType}
                onChange={(e) => setNewForm({ ...newForm, serviceType: e.target.value })}
                className="rounded-xl border border-slate-300 px-3 py-2 bg-white"
              >
                <option>Residential Cleaning</option>
                <option>Commercial Cleaning</option>
                <option>Deep Cleaning</option>
                <option>End-of-Tenancy / Moving Cleaning</option>
                <option>Airbnb / Short-Term Rental Cleaning</option>
                <option>Ironing Services</option>
                <option>Carpet Cleaning</option>
                <option>Oven Cleaning</option>
              </select>
              <input
                required
                placeholder="Postcode * (e.g. AA1 1AA)"
                value={newForm.postcode}
                onChange={(e) => setNewForm({ ...newForm, postcode: e.target.value })}
                className="rounded-xl border border-slate-300 px-3 py-2 uppercase"
              />
              <input
                type="date"
                value={newForm.preferredDate}
                onChange={(e) => setNewForm({ ...newForm, preferredDate: e.target.value })}
                className="rounded-xl border border-slate-300 px-3 py-2"
              />
              <input
                type="number"
                step="0.01"
                placeholder="Quoted Amount (£)"
                value={newForm.quotedAmountGbp}
                onChange={(e) => setNewForm({ ...newForm, quotedAmountGbp: e.target.value })}
                className="rounded-xl border border-slate-300 px-3 py-2"
              />
              <textarea
                rows={3}
                placeholder="Details / scope of cleaning..."
                value={newForm.additionalDetails}
                onChange={(e) => setNewForm({ ...newForm, additionalDetails: e.target.value })}
                className="sm:col-span-2 rounded-xl border border-slate-300 px-3 py-2"
              />
              <label className="sm:col-span-2 inline-flex items-center gap-2 text-slate-600">
                <input
                  type="checkbox"
                  checked={newForm.notifyCustomer}
                  onChange={(e) => setNewForm({ ...newForm, notifyCustomer: e.target.checked })}
                />
                <span>Send quote confirmation email to customer</span>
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
              <button
                type="submit"
                className="px-5 py-2 rounded-xl bg-[#102B4E] text-white text-xs font-bold"
              >
                Create Quote
              </button>
            </div>
          </form>
        </div>
      )}
    </AdminShell>
  );
}
