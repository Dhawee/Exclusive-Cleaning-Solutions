"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { RefreshCw, Search, X, ExternalLink, Loader2, AlertCircle } from "lucide-react";
import { AdminShell } from "../layouts/AdminShell";
import { adminFetch, isUnauthorizedError } from "../utils/api";
import {
  formatCurrency,
  formatDateOnly,
  formatDateTime,
  formatDetailKey,
  formatDetailValue,
  formatHumanAction,
  formatHumanResourceType,
  formatHumanStatus,
  getResourceLink,
} from "../utils/formatters";

interface AuditLogRow {
  id: string;
  admin_id: string | null;
  admin_name: string | null;
  actor_email: string | null;
  action: string;
  resource_type: string;
  resource_id: string | null;
  resolved_resource_reference?: string | null;
  details: Record<string, unknown>;
  status: "success" | "failure" | "denied";
  created_at: string;
}

interface DirectRecordState {
  open: boolean;
  loading: boolean;
  error: string | null;
  resourceType: string;
  resourceId: string | null;
  referenceLabel: string;
  record: Record<string, unknown> | null;
}

export function AuditLogsPage() {
  const [logs, setLogs] = useState<AuditLogRow[]>([]);
  const [actionFilter, setActionFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [selectedLog, setSelectedLog] = useState<AuditLogRow | null>(null);
  const [directView, setDirectView] = useState<DirectRecordState>({
    open: false,
    loading: false,
    error: null,
    resourceType: "",
    resourceId: null,
    referenceLabel: "",
    record: null,
  });

  const loadLogs = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (actionFilter) qs.set("action", actionFilter);
      if (statusFilter) qs.set("status", statusFilter);
      const res = await adminFetch<{ logs: AuditLogRow[] }>(`/api/admin/audit-logs?${qs.toString()}`);
      setLogs(res.logs);
    } catch (err) {
      if (!isUnauthorizedError(err)) {
        // handled gracefully
      }
    } finally {
      setLoading(false);
    }
  }, [actionFilter, statusFilter]);

  useEffect(() => {
    loadLogs();
  }, [loadLogs]);

  const openDirectRecord = async (resourceType: string, resourceId: string | null, referenceLabel: string) => {
    if (!resourceId) return;
    setSelectedLog(null);
    setDirectView({
      open: true,
      loading: true,
      error: null,
      resourceType,
      resourceId,
      referenceLabel,
      record: null,
    });

    try {
      let endpoint = "";
      let key: "quote" | "booking" | "customer" | "conversation" | null = null;
      if (resourceType === "quote_request" || resourceType === "quote") {
        endpoint = `/api/admin/quotes/${resourceId}`;
        key = "quote";
      } else if (resourceType === "booking") {
        endpoint = `/api/admin/bookings/${resourceId}`;
        key = "booking";
      } else if (resourceType === "customer") {
        endpoint = `/api/admin/customers/${resourceId}`;
        key = "customer";
      } else if (resourceType === "conversation") {
        endpoint = `/api/admin/communications/conversations/${resourceId}`;
        key = "conversation";
      }

      if (!endpoint || !key) {
        setDirectView((prev) => ({
          ...prev,
          loading: false,
          error: "Direct preview is not applicable for this system record type.",
        }));
        return;
      }

      const res = await adminFetch<Record<string, unknown>>(endpoint);
      const recordObj = (res[key] as Record<string, unknown>) || null;
      setDirectView((prev) => ({
        ...prev,
        loading: false,
        record: recordObj,
      }));
    } catch (err) {
      if (!isUnauthorizedError(err)) {
        setDirectView((prev) => ({
          ...prev,
          loading: false,
          error:
            err instanceof Error
              ? `${err.message} (This record may have been moved to Trash or permanently deleted.)`
              : "Record could not be found.",
        }));
      }
    }
  };

  return (
    <AdminShell
      title="Security & Administrative Activity Logs"
      subtitle="Audit trail of logins, password resets, permission changes, exports, and record updates. Click any row or reference for details."
    >
      <div className="space-y-4">
        <div className="ecs-admin-card p-4 flex flex-wrap items-center gap-3 text-xs">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={actionFilter}
              onChange={(e) => setActionFilter(e.target.value)}
              placeholder="Filter by activity (e.g. login, quote, booking, export)..."
              className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-xl border border-slate-200 px-3 py-2 bg-white"
          >
            <option value="">All Outcomes</option>
            <option value="success">Success</option>
            <option value="failure">Failure</option>
            <option value="denied">Permission Denied</option>
          </select>
          <button
            type="button"
            onClick={loadLogs}
            className="p-2 rounded-xl border border-slate-200 hover:bg-slate-50"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
          </button>
        </div>

        <div className="ecs-admin-card overflow-hidden">
          <div className="w-full overflow-x-auto lg:overflow-x-visible ecs-admin-scrollbar">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold uppercase tracking-wider">
                <tr>
                  <th className="px-2.5 py-2.5 xl:px-3 xl:py-3">Date &amp; Time</th>
                  <th className="px-2.5 py-2.5 xl:px-3 xl:py-3 hidden sm:table-cell">Administrator</th>
                  <th className="px-2.5 py-2.5 xl:px-3 xl:py-3">Action</th>
                  <th className="px-2.5 py-2.5 xl:px-3 xl:py-3">Resource Reference</th>
                  <th className="px-2.5 py-2.5 xl:px-3 xl:py-3">Outcome</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {logs.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="p-8 text-center text-slate-400">
                      {loading ? "Loading activity logs..." : "No activity logs found."}
                    </td>
                  </tr>
                ) : (
                  logs.map((l) => {
                    const refLabel = l.resolved_resource_reference || formatHumanResourceType(l.resource_type);
                    const canOpenDirect =
                      Boolean(l.resource_id) &&
                      ["quote_request", "quote", "booking", "customer", "conversation"].includes(l.resource_type);
                    return (
                      <tr
                        key={l.id}
                        onClick={() => setSelectedLog(l)}
                        className="hover:bg-[#EAF1F8]/50 cursor-pointer transition-colors"
                      >
                        <td className="px-2.5 py-2.5 xl:px-3 xl:py-3 text-slate-500 xl:whitespace-nowrap">{formatDateTime(l.created_at)}</td>
                        <td className="px-2.5 py-2.5 xl:px-3 xl:py-3 hidden sm:table-cell min-w-0">
                          <div className="font-bold text-slate-800 break-words">{l.admin_name || l.actor_email || "System"}</div>
                          {l.actor_email && <div className="text-[11px] text-slate-500 break-all">{l.actor_email}</div>}
                        </td>
                        <td className="px-2.5 py-2.5 xl:px-3 xl:py-3 font-semibold text-[#102B4E] break-words min-w-0">
                          <div>{formatHumanAction(l.action)}</div>
                          <div className="text-[11px] font-normal text-slate-500 sm:hidden">
                            {l.admin_name || l.actor_email || "System"}
                          </div>
                        </td>
                        <td className="px-2.5 py-2.5 xl:px-3 xl:py-3 text-slate-700 min-w-0" onClick={(e) => e.stopPropagation()}>
                          {canOpenDirect && l.resolved_resource_reference ? (
                            <button
                              type="button"
                              onClick={() => openDirectRecord(l.resource_type, l.resource_id, refLabel)}
                              className="inline-flex items-center gap-1 font-mono font-bold text-[#102B4E] hover:text-[#28ABE3] hover:underline break-all text-left"
                            >
                              <span>{refLabel}</span>
                              <ExternalLink className="w-3 h-3 shrink-0" />
                            </button>
                          ) : (
                            <span className="text-slate-600 break-words">{refLabel}</span>
                          )}
                        </td>
                        <td className="px-2.5 py-2.5 xl:px-3 xl:py-3">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                              l.status === "success"
                                ? "bg-emerald-50 text-emerald-700"
                                : l.status === "denied"
                                  ? "bg-amber-50 text-amber-800"
                                  : "bg-red-50 text-red-700"
                            }`}
                          >
                            {l.status}
                          </span>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Activity Detail Modal */}
      {selectedLog && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50"
          onClick={() => setSelectedLog(null)}
        >
          <div
            className="w-full max-w-lg bg-white rounded-3xl p-6 space-y-4 shadow-2xl text-xs"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between border-b border-slate-100 pb-3">
              <div>
                <div className="text-[11px] uppercase tracking-wider font-bold text-[#28ABE3]">
                  Activity Log Details
                </div>
                <h2 className="text-base font-extrabold text-slate-900 mt-0.5">
                  {formatHumanAction(selectedLog.action)}
                </h2>
              </div>
              <button type="button" onClick={() => setSelectedLog(null)} className="p-1.5 rounded-xl hover:bg-slate-100">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3 bg-slate-50 p-4 rounded-2xl border border-slate-200">
              <div>
                <div className="text-slate-500">Administrator</div>
                <div className="font-bold text-slate-900">
                  {selectedLog.admin_name || selectedLog.actor_email || "System"}
                </div>
              </div>
              <div>
                <div className="text-slate-500">Date &amp; Time</div>
                <div className="font-semibold text-slate-800">{formatDateTime(selectedLog.created_at)}</div>
              </div>
              <div>
                <div className="text-slate-500">Record Type</div>
                <div className="font-semibold text-slate-800">
                  {formatHumanResourceType(selectedLog.resource_type)}
                </div>
              </div>
              <div>
                <div className="text-slate-500">Affected Record</div>
                {selectedLog.resource_id &&
                ["quote_request", "quote", "booking", "customer", "conversation"].includes(selectedLog.resource_type) ? (
                  <button
                    type="button"
                    onClick={() =>
                      openDirectRecord(
                        selectedLog.resource_type,
                        selectedLog.resource_id,
                        selectedLog.resolved_resource_reference || formatHumanResourceType(selectedLog.resource_type)
                      )
                    }
                    className="inline-flex items-center gap-1 font-mono font-bold text-[#102B4E] hover:text-[#28ABE3] hover:underline"
                  >
                    <span>
                      {selectedLog.resolved_resource_reference ||
                        formatHumanResourceType(selectedLog.resource_type)}
                    </span>
                    <ExternalLink className="w-3 h-3" />
                  </button>
                ) : (
                  <div className="font-semibold text-slate-800">
                    {selectedLog.resolved_resource_reference || "—"}
                  </div>
                )}
              </div>
            </div>

            {selectedLog.details && Object.keys(selectedLog.details).length > 0 && (
              <div className="space-y-1.5">
                <div className="font-bold text-slate-700">Additional Details</div>
                <div className="bg-slate-50 rounded-2xl border border-slate-200 p-3 space-y-1.5 max-h-52 overflow-y-auto ecs-admin-scrollbar">
                  {Object.entries(selectedLog.details).map(([k, v]) => (
                    <div key={k} className="flex items-start justify-between gap-3 border-b border-slate-100 last:border-0 pb-1 last:pb-0">
                      <span className="text-slate-500">{formatDetailKey(k)}:</span>
                      <span className="font-semibold text-slate-800 text-right break-words">
                        {formatDetailValue(k, v)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setSelectedLog(null)}
                className="px-4 py-2 rounded-xl bg-[#102B4E] text-white font-bold"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Direct Record Detail Modal (opened directly without intermediate page load) */}
      {directView.open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/55"
          onClick={() => setDirectView((prev) => ({ ...prev, open: false }))}
        >
          <div
            className="w-full max-w-xl bg-white rounded-3xl p-6 space-y-4 shadow-2xl text-xs max-h-[90vh] overflow-y-auto ecs-admin-scrollbar"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between border-b border-slate-100 pb-3">
              <div>
                <div className="text-[11px] uppercase tracking-wider font-bold text-[#28ABE3]">
                  {formatHumanResourceType(directView.resourceType)} Details
                </div>
                <h2 className="text-base font-extrabold text-slate-900 mt-0.5 font-mono">
                  {directView.referenceLabel}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setDirectView((prev) => ({ ...prev, open: false }))}
                className="p-1.5 rounded-xl hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {directView.loading ? (
              <div className="py-10 flex items-center justify-center gap-2 text-slate-600">
                <Loader2 className="w-5 h-5 animate-spin text-[#28ABE3]" />
                <span>Retrieving record details...</span>
              </div>
            ) : directView.error ? (
              <div className="p-4 rounded-2xl bg-red-50 border border-red-200 text-red-700 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{directView.error}</span>
              </div>
            ) : directView.record ? (
              <div className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-slate-50 p-4 rounded-2xl border border-slate-200">
                  {Boolean(directView.record.reference_code) && (
                    <div>
                      <span className="text-slate-500 block">Reference</span>
                      <strong className="font-mono text-[#102B4E]">{String(directView.record.reference_code)}</strong>
                    </div>
                  )}
                  {Boolean(directView.record.customer_name || directView.record.full_name) && (
                    <div>
                      <span className="text-slate-500 block">Customer</span>
                      <strong>{String(directView.record.customer_name || directView.record.full_name)}</strong>
                    </div>
                  )}
                  {Boolean(directView.record.customer_email || directView.record.email) && (
                    <div>
                      <span className="text-slate-500 block">Email</span>
                      <strong className="break-all">{String(directView.record.customer_email || directView.record.email)}</strong>
                    </div>
                  )}
                  {Boolean(directView.record.customer_phone || directView.record.phone) && (
                    <div>
                      <span className="text-slate-500 block">Phone</span>
                      <strong>{String(directView.record.customer_phone || directView.record.phone)}</strong>
                    </div>
                  )}
                  {Boolean(directView.record.service_type) && (
                    <div>
                      <span className="text-slate-500 block">Service</span>
                      <strong>{String(directView.record.service_type)}</strong>
                    </div>
                  )}
                  {Boolean(directView.record.postcode) && (
                    <div>
                      <span className="text-slate-500 block">Postcode</span>
                      <strong>{String(directView.record.postcode)}</strong>
                    </div>
                  )}
                  {Boolean(directView.record.status) && (
                    <div>
                      <span className="text-slate-500 block">Status</span>
                      <strong>{formatHumanStatus(String(directView.record.status))}</strong>
                    </div>
                  )}
                  {Boolean(directView.record.service_job_status) && (
                    <div>
                      <span className="text-slate-500 block">Service Job Status</span>
                      <strong>{formatHumanStatus(String(directView.record.service_job_status))}</strong>
                    </div>
                  )}
                  {Boolean(directView.record.scheduled_date) && (
                    <div>
                      <span className="text-slate-500 block">Scheduled Date</span>
                      <strong>
                        {formatDateOnly(String(directView.record.scheduled_date))}{" "}
                        {directView.record.start_time ? `(${String(directView.record.start_time).slice(0, 5)}–${String(directView.record.end_time || "").slice(0, 5)})` : ""}
                      </strong>
                    </div>
                  )}
                  {(directView.record.quoted_amount_gbp !== undefined && directView.record.quoted_amount_gbp !== null) ||
                  (directView.record.price_gbp !== undefined && directView.record.price_gbp !== null) ? (
                    <div>
                      <span className="text-slate-500 block">Amount</span>
                      <strong>
                        {formatCurrency(
                          (directView.record.quoted_amount_gbp ?? directView.record.price_gbp) as number
                        )}
                      </strong>
                    </div>
                  ) : null}
                  {Boolean(directView.record.last_handled_by_name) && (
                    <div>
                      <span className="text-slate-500 block">Last Attended By</span>
                      <strong>{String(directView.record.last_handled_by_name)}</strong>
                    </div>
                  )}
                  {Boolean(directView.record.additional_details || directView.record.customer_notes) && (
                    <div className="sm:col-span-2 pt-2 border-t border-slate-200">
                      <span className="text-slate-500 block mb-1">Notes / Details</span>
                      <p className="text-slate-800 whitespace-pre-wrap">
                        {String(directView.record.additional_details || directView.record.customer_notes)}
                      </p>
                    </div>
                  )}
                </div>
              </div>
            ) : null}

            <div className="flex items-center justify-between pt-2 border-t border-slate-100">
              {getResourceLink(directView.resourceType, directView.resourceId) && !directView.error ? (
                <Link
                  href={getResourceLink(directView.resourceType, directView.resourceId)!}
                  className="inline-flex items-center gap-1 font-bold text-[#102B4E] hover:text-[#28ABE3] hover:underline"
                >
                  <span>Open in Section</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </Link>
              ) : (
                <span />
              )}
              <button
                type="button"
                onClick={() => setDirectView((prev) => ({ ...prev, open: false }))}
                className="px-4 py-2 rounded-xl bg-[#102B4E] text-white font-bold"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </AdminShell>
  );
}
