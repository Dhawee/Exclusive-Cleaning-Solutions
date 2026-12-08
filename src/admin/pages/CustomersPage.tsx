"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Search, Plus, X, Archive, RefreshCw } from "lucide-react";
import { AdminShell } from "../layouts/AdminShell";
import { ExportToolbar } from "../components/ExportToolbar";
import { InternalNotesPanel } from "../components/InternalNotesPanel";
import { StatusBadge } from "../components/StatusBadge";
import { InternalNoteEntry } from "../types";
import { adminFetch, isUnauthorizedError } from "../utils/api";
import { useAdminAuth } from "../utils/auth";
import { useAdminToast } from "../components/AdminToast";
import { formatDateOnly, formatDateTime, formatDuration } from "../utils/formatters";

interface CustomerRow {
  id: string;
  full_name: string;
  email: string | null;
  phone: string | null;
  whatsapp_number: string | null;
  postcode: string | null;
  address_line: string | null;
  property_type: string | null;
  property_size: string | null;
  source: string;
  is_archived: boolean;
  quotes_count?: number;
  bookings_count?: number;
  conversations_count?: number;
  calls_count?: number;
  created_at: string;
}

export function CustomersPage() {
  const { hasPermission, hasAnyPermission } = useAdminAuth();
  const toast = useAdminToast();
  const [customers, setCustomers] = useState<CustomerRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [banner, setBanner] = useState<string | null>(null);
  const [sortBy, setSortBy] = useState("created_at");
  const [sortOrder, setSortOrder] = useState<"asc" | "desc">("desc");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  const [activeId, setActiveId] = useState<string | null>(null);
  const [detail, setDetail] = useState<{
    customer: CustomerRow;
    quotes: Array<{ id: string; reference_code: string; service_type: string; status: string; created_at: string }>;
    bookings: Array<{ id: string; reference_code: string; service_type: string; scheduled_date: string; status: string }>;
    conversations: Array<{ id: string; channel: string; subject: string; status: string; last_message_at: string }>;
    calls: Array<{ id: string; direction: string; to_number: string; status: string; duration_seconds: number; started_at: string }>;
    internalNotes: InternalNoteEntry[];
  } | null>(null);

  const [showCreate, setShowCreate] = useState(false);
  const [form, setForm] = useState({
    fullName: "",
    email: "",
    phone: "",
    postcode: "",
    addressLine: "",
    propertyType: "",
    propertySize: "",
    whatsappOptIn: false,
  });

  const loadCustomers = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (search) qs.set("search", search);
      qs.set("sortBy", sortBy);
      qs.set("sortOrder", sortOrder);
      const res = await adminFetch<{ customers: CustomerRow[] }>(`/api/admin/customers?${qs.toString()}`);
      setCustomers(res.customers);
    } catch (err) {
      if (!isUnauthorizedError(err)) {
        // handled gracefully
      }
    } finally {
      setLoading(false);
    }
  }, [search, sortBy, sortOrder]);

  const loadDetail = useCallback(async (id: string) => {
    try {
      const res = await adminFetch<NonNullable<typeof detail>>(`/api/admin/customers/${id}`);
      setDetail(res);
    } catch (err) {
      if (!isUnauthorizedError(err)) {
        setActiveId(null);
        setDetail(null);
        setBanner(
          err instanceof Error
            ? `${err.message} (It may have been moved to Trash or removed.)`
            : "Customer record could not be found."
        );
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
    loadCustomers();
  }, [loadCustomers]);

  useEffect(() => {
    if (activeId) loadDetail(activeId);
  }, [activeId, loadDetail]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await adminFetch("/api/admin/customers", {
        method: "POST",
        body: JSON.stringify(form),
      });
      setShowCreate(false);
      setForm({
        fullName: "",
        email: "",
        phone: "",
        postcode: "",
        addressLine: "",
        propertyType: "",
        propertySize: "",
        whatsappOptIn: false,
      });
      toast.success("Customer record created.");
      await loadCustomers();
    } catch (err) {
      if (!isUnauthorizedError(err)) {
        toast.error(err instanceof Error ? err.message : "Failed to create customer.");
      }
    }
  };

  const handleArchive = async (id: string) => {
    if (!confirm("Move this customer record to Trash?")) return;
    try {
      await adminFetch(`/api/admin/customers/${id}`, { method: "DELETE" });
      toast.success("Customer moved to Trash.");
      setActiveId(null);
      setDetail(null);
      await loadCustomers();
    } catch (err) {
      if (!isUnauthorizedError(err)) {
        toast.error(err instanceof Error ? err.message : "Failed to delete customer.");
      }
    }
  };

  return (
    <AdminShell
      title="Customer Directory & 360° Profiles"
      subtitle="View customer contact details, linked quotes, bookings, cross-channel conversations, and call logs."
      actions={
        <div className="flex flex-wrap items-center gap-2">
          {hasAnyPermission("customers.export", "reports.export") && (
            <ExportToolbar
              dataset="customers"
              filters={{ search: search || undefined, sortBy, sortOrder }}
              selectedIds={selectedIds.length > 0 ? selectedIds : undefined}
              label={selectedIds.length > 0 ? `Export (${selectedIds.length})` : "Export View"}
            />
          )}
          {hasPermission("customers.create") && (
            <button
              type="button"
              onClick={() => setShowCreate(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#102B4E] text-white text-xs font-bold hover:bg-[#0B203B]"
            >
              <Plus className="w-4 h-4 text-[#28ABE3]" />
              <span>Add Customer</span>
            </button>
          )}
        </div>
      }
    >
      <div className="space-y-4">
        {banner && (
          <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs">{banner}</div>
        )}
        <div className="ecs-admin-card p-4 flex flex-wrap items-center gap-3 text-xs">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search customer name, email, telephone, or postcode..."
              className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200"
            />
          </div>
          <select
            value={`${sortBy}:${sortOrder}`}
            onChange={(e) => {
              const [c, o] = e.target.value.split(":");
              setSortBy(c);
              setSortOrder(o as "asc" | "desc");
            }}
            className="rounded-xl border border-slate-200 px-3 py-2 bg-white"
          >
            <option value="created_at:desc">Newest Customers</option>
            <option value="full_name:asc">Name A–Z</option>
            <option value="full_name:desc">Name Z–A</option>
            <option value="postcode:asc">Postcode</option>
          </select>
          <button
            type="button"
            onClick={loadCustomers}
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
                  <th className="p-3 w-8">
                    <input
                      type="checkbox"
                      checked={customers.length > 0 && selectedIds.length === customers.length}
                      onChange={(e) => setSelectedIds(e.target.checked ? customers.map((c) => c.id) : [])}
                    />
                  </th>
                  <th className="p-3">Customer</th>
                  <th className="p-3 hidden md:table-cell">Phone / WhatsApp</th>
                  <th className="p-3 hidden lg:table-cell">Location</th>
                  <th className="p-3 hidden sm:table-cell">Activity</th>
                  <th className="p-3 hidden xl:table-cell">Source</th>
                  <th className="p-3 text-right">Profile</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {customers.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="p-8 text-center text-slate-400">
                      {loading ? "Loading customers..." : "No customers found."}
                    </td>
                  </tr>
                ) : (
                  customers.map((c) => (
                    <tr key={c.id} className="hover:bg-slate-50/80">
                      <td className="p-3">
                        <input
                          type="checkbox"
                          checked={selectedIds.includes(c.id)}
                          onChange={() =>
                            setSelectedIds((prev) =>
                              prev.includes(c.id) ? prev.filter((x) => x !== c.id) : [...prev, c.id]
                            )
                          }
                        />
                      </td>
                      <td className="p-3 min-w-0">
                        <div className="font-bold text-slate-900 break-words">{c.full_name}</div>
                        <div className="text-[11px] text-slate-500 break-all">{c.email || "No email"}</div>
                        <div className="text-[11px] text-slate-500 md:hidden">{c.phone || c.whatsapp_number || "—"}</div>
                      </td>
                      <td className="p-3 hidden md:table-cell text-slate-700">{c.phone || c.whatsapp_number || "—"}</td>
                      <td className="p-3 hidden lg:table-cell text-slate-600">
                        {c.postcode || "—"} {c.property_type ? `• ${c.property_type}` : ""}
                      </td>
                      <td className="p-3 hidden sm:table-cell text-[11px] text-slate-600">
                        {c.quotes_count ?? 0} quotes • {c.bookings_count ?? 0} bookings • {c.conversations_count ?? 0} threads
                      </td>
                      <td className="p-3.5 capitalize text-slate-500">{c.source.replace(/_/g, " ")}</td>
                      <td className="p-3.5 text-right">
                        <button
                          type="button"
                          onClick={() => setActiveId(c.id)}
                          className="px-3 py-1.5 rounded-lg bg-[#EAF1F8] text-[#102B4E] font-bold hover:bg-[#d8e8f5]"
                        >
                          View 360°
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

      {/* 360 Customer Profile Drawer */}
      {activeId && detail && (
        <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/50">
          <div className="w-full max-w-2xl bg-white h-full overflow-y-auto ecs-admin-scrollbar p-6 space-y-6 shadow-2xl">
            <div className="flex items-start justify-between border-b border-slate-200 pb-4">
              <div>
                <h2 className="text-lg font-extrabold text-slate-900">{detail.customer.full_name}</h2>
                <p className="text-xs text-slate-500">
                  {detail.customer.email || "No email"} • {detail.customer.phone || "No phone"} •{" "}
                  {detail.customer.postcode || "No postcode"}
                </p>
              </div>
              <div className="flex items-center gap-2">
                {hasAnyPermission("customers.export", "reports.export") && (
                  <ExportToolbar dataset="customers" recordId={detail.customer.id} label="Record" />
                )}
                {hasPermission("customers.delete") && (
                  <button
                    type="button"
                    onClick={() => handleArchive(detail.customer.id)}
                    className="p-2 rounded-xl text-red-600 hover:bg-red-50"
                    title="Archive customer"
                  >
                    <Archive className="w-4 h-4" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setActiveId(null);
                    setDetail(null);
                  }}
                  className="p-2 rounded-xl hover:bg-slate-100"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
                <h3 className="font-bold text-slate-800">Quote Requests ({detail.quotes.length})</h3>
                {detail.quotes.map((q) => (
                  <div key={q.id} className="flex items-center justify-between py-1 border-b border-slate-100 last:border-0">
                    <span>
                      <strong>{q.reference_code}</strong> • {q.service_type}
                    </span>
                    <StatusBadge code={q.status} />
                  </div>
                ))}
                {detail.quotes.length === 0 && <p className="text-slate-400">None</p>}
              </div>

              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
                <h3 className="font-bold text-slate-800">Bookings ({detail.bookings.length})</h3>
                {detail.bookings.map((b) => (
                  <div key={b.id} className="flex items-center justify-between py-1 border-b border-slate-100 last:border-0">
                    <span>
                      <strong>{b.reference_code}</strong> • {formatDateOnly(b.scheduled_date)}
                    </span>
                    <StatusBadge code={b.status} />
                  </div>
                ))}
                {detail.bookings.length === 0 && <p className="text-slate-400">None</p>}
              </div>

              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
                <h3 className="font-bold text-slate-800">Conversations ({detail.conversations.length})</h3>
                {detail.conversations.map((c) => (
                  <div key={c.id} className="flex items-center justify-between py-1 border-b border-slate-100 last:border-0">
                    <span className="truncate max-w-[180px]">
                      <strong className="uppercase">{c.channel}</strong>: {c.subject || "Thread"}
                    </span>
                    <StatusBadge code={c.status} />
                  </div>
                ))}
                {detail.conversations.length === 0 && <p className="text-slate-400">None</p>}
              </div>

              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
                <h3 className="font-bold text-slate-800">Phone Calls ({detail.calls.length})</h3>
                {detail.calls.map((cl) => (
                  <div key={cl.id} className="flex items-center justify-between py-1 border-b border-slate-100 last:border-0">
                    <span>
                      {cl.direction} • {formatDuration(cl.duration_seconds)}
                    </span>
                    <span className="text-slate-500">{formatDateTime(cl.started_at)}</span>
                  </div>
                ))}
                {detail.calls.length === 0 && <p className="text-slate-400">None</p>}
              </div>
            </div>

            <InternalNotesPanel
              recordType="customer"
              recordId={detail.customer.id}
              customerId={detail.customer.id}
              notes={detail.internalNotes}
              onAdded={() => loadDetail(detail.customer.id)}
            />
          </div>
        </div>
      )}

      {/* Create Customer Modal */}
      {showCreate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50">
          <form onSubmit={handleCreate} className="w-full max-w-md bg-white rounded-3xl p-6 space-y-3 shadow-2xl text-xs">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h2 className="text-base font-extrabold text-slate-900">Add Customer</h2>
              <button type="button" onClick={() => setShowCreate(false)}>
                <X className="w-5 h-5" />
              </button>
            </div>
            <input
              required
              placeholder="Full Name *"
              value={form.fullName}
              onChange={(e) => setForm({ ...form, fullName: e.target.value })}
              className="w-full rounded-xl border border-slate-300 px-3 py-2"
            />
            <input
              type="email"
              placeholder="Email Address"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              className="w-full rounded-xl border border-slate-300 px-3 py-2"
            />
            <input
              placeholder="Phone / WhatsApp Number"
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
              className="w-full rounded-xl border border-slate-300 px-3 py-2"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                placeholder="Postcode"
                value={form.postcode}
                onChange={(e) => setForm({ ...form, postcode: e.target.value })}
                className="rounded-xl border border-slate-300 px-3 py-2 uppercase"
              />
              <input
                placeholder="Property Type"
                value={form.propertyType}
                onChange={(e) => setForm({ ...form, propertyType: e.target.value })}
                className="rounded-xl border border-slate-300 px-3 py-2"
              />
            </div>
            <input
              placeholder="Address Line"
              value={form.addressLine}
              onChange={(e) => setForm({ ...form, addressLine: e.target.value })}
              className="w-full rounded-xl border border-slate-300 px-3 py-2"
            />
            <label className="inline-flex items-center gap-2 text-slate-600">
              <input
                type="checkbox"
                checked={form.whatsappOptIn}
                onChange={(e) => setForm({ ...form, whatsappOptIn: e.target.checked })}
              />
              <span>Customer opted in to WhatsApp Business messages</span>
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowCreate(false)}
                className="px-4 py-2 rounded-xl border border-slate-200 font-semibold"
              >
                Cancel
              </button>
              <button type="submit" className="px-5 py-2 rounded-xl bg-[#102B4E] text-white font-bold">
                Save Customer
              </button>
            </div>
          </form>
        </div>
      )}
    </AdminShell>
  );
}
