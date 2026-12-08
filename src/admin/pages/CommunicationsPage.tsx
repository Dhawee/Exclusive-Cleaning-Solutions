"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Mail,
  MessageCircle,
  Phone,
  Globe,
  Send,
  RefreshCw,
  Search,
  Plus,
  X,
  CheckCircle2,
  AlertCircle,
  Trash2,
  UserCheck,
  FileText,
} from "lucide-react";
import { AdminShell } from "../layouts/AdminShell";
import { ExportToolbar } from "../components/ExportToolbar";
import { InternalNotesPanel } from "../components/InternalNotesPanel";
import { SoftPhonePanel } from "../components/SoftPhonePanel";
import { StatusBadge } from "../components/StatusBadge";
import { InternalNoteEntry, RequestStatusOption } from "../types";
import { adminFetch, isUnauthorizedError } from "../utils/api";
import { useAdminAuth } from "../utils/auth";
import { useAdminToast } from "../components/AdminToast";
import { buildDefaultMessageTemplate, formatDateTime, formatDuration, renderMessageTemplate } from "../utils/formatters";

interface MessageTemplateItem {
  id: string;
  category: string;
  name: string;
  subject_template: string | null;
  body_template: string;
}

interface ConversationRow {
  id: string;
  customer_id: string;
  customer_name: string;
  customer_email: string | null;
  customer_phone: string | null;
  customer_whatsapp: string | null;
  channel: "email" | "whatsapp" | "website_message" | "quote_thread" | "phone";
  subject: string | null;
  status: string;
  unread_count: number;
  last_message_preview: string | null;
  last_message_at: string;
  quote_reference: string | null;
  booking_reference: string | null;
  last_handled_by_name?: string | null;
}

interface MessageRow {
  id: string;
  channel: string;
  direction: "inbound" | "outbound";
  sender_type: string;
  sender_admin_name?: string | null;
  source_system: string;
  from_address: string | null;
  to_address: string | null;
  subject: string | null;
  body_text: string;
  delivery_status: string;
  error_message: string | null;
  sent_at: string;
}

interface CallLogRow {
  id: string;
  customer_id: string | null;
  customer_name: string | null;
  direction: string;
  from_number: string;
  to_number: string;
  status: string;
  duration_seconds: number;
  outcome: string | null;
  notes: string | null;
  recording_url: string | null;
  admin_name: string | null;
  started_at: string;
}

export function CommunicationsPage() {
  const { admin, hasPermission, hasAnyPermission } = useAdminAuth();
  const toast = useAdminToast();
  const [tab, setTab] = useState<"inbox" | "calls">("inbox");

  const [conversations, setConversations] = useState<ConversationRow[]>([]);
  const [statuses, setStatuses] = useState<RequestStatusOption[]>([]);
  const [templates, setTemplates] = useState<MessageTemplateItem[]>([]);
  const [selectedReplyTemplateId, setSelectedReplyTemplateId] = useState("");
  const [selectedComposeTemplateId, setSelectedComposeTemplateId] = useState("");
  const [showManageTemplates, setShowManageTemplates] = useState(false);
  const [editingTemplateId, setEditingTemplateId] = useState<string | null>(null);
  const [tplForm, setTplForm] = useState({ category: "general_response", name: "", subjectTemplate: "", bodyTemplate: "" });
  const [search, setSearch] = useState("");
  const [channelFilter, setChannelFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");

  const [activeConvId, setActiveConvId] = useState<string | null>(null);
  const [thread, setThread] = useState<{
    conversation: ConversationRow & { whatsapp_opt_in?: boolean };
    messages: MessageRow[];
    internalNotes: InternalNoteEntry[];
    handlers?: Array<{ id: string; admin_name: string; action_summary: string; created_at: string }>;
  } | null>(null);

  const [replyChannel, setReplyChannel] = useState<"email" | "whatsapp">("email");
  const [replySubject, setReplySubject] = useState("");
  const [replyBody, setReplyBody] = useState("");
  const [whatsappTemplate, setWhatsappTemplate] = useState("");
  const [sending, setSending] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [banner, setBanner] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  // Compose new email/WhatsApp modal
  const [showCompose, setShowCompose] = useState(false);
  const [composeChannel, setComposeChannel] = useState<"email" | "whatsapp">("email");
  const [composeTo, setComposeTo] = useState("");
  const [composeSubject, setComposeSubject] = useState("");
  const [composeBody, setComposeBody] = useState("");
  const [composeTemplate, setComposeTemplate] = useState("");

  // Calls state
  const [calls, setCalls] = useState<CallLogRow[]>([]);
  const [softPhoneTarget, setSoftPhoneTarget] = useState("");
  const [softPhoneCustomerId, setSoftPhoneCustomerId] = useState<string | undefined>(undefined);

  const loadConversations = useCallback(async () => {
    try {
      const qs = new URLSearchParams();
      if (search) qs.set("search", search);
      if (channelFilter) qs.set("channel", channelFilter);
      if (statusFilter) qs.set("status", statusFilter);
      if (fromDate) qs.set("from", fromDate);
      if (toDate) qs.set("to", toDate);

      const [cRes, sRes, tRes] = await Promise.all([
        adminFetch<{ conversations: ConversationRow[] }>(`/api/admin/communications/conversations?${qs.toString()}`),
        adminFetch<{ statuses: RequestStatusOption[] }>(`/api/admin/workflows/statuses?recordType=message`),
        adminFetch<{ templates: MessageTemplateItem[] }>(`/api/admin/communications/templates`).catch(() => ({
          templates: [],
        })),
      ]);
      setConversations(cRes.conversations);
      setStatuses(sRes.statuses);
      setTemplates(tRes.templates || []);
    } catch (err) {
      if (!isUnauthorizedError(err)) {
        setBanner({ type: "err", text: err instanceof Error ? err.message : "Failed to load conversations." });
      }
    }
  }, [search, channelFilter, statusFilter, fromDate, toDate]);

  const loadThread = useCallback(async (convId: string, preserveBody = false) => {
    try {
      const res = await adminFetch<NonNullable<typeof thread>>(
        `/api/admin/communications/conversations/${convId}`
      );
      setThread(res);
      setReplyChannel(res.conversation.channel === "whatsapp" ? "whatsapp" : "email");
      setSelectedReplyTemplateId("");
      if (!preserveBody) {
        setReplyBody(
          buildDefaultMessageTemplate({
            customerName: res.conversation.customer_name,
            referenceCode: res.conversation.quote_reference || res.conversation.booking_reference,
            adminName: admin?.fullName,
          })
        );
      }
    } catch (err) {
      if (!isUnauthorizedError(err)) {
        setActiveConvId(null);
        setThread(null);
        setBanner({
          type: "err",
          text:
            err instanceof Error
              ? `${err.message} (It may have been moved to Trash or removed.)`
              : "Conversation could not be found.",
        });
      }
    }
  }, [admin?.fullName]);

  useEffect(() => {
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      const idParam = params.get("id");
      if (idParam) setActiveConvId(idParam);
      if (params.get("templates") === "1" && admin?.isMainAdmin) {
        setShowManageTemplates(true);
      }
    }
  }, [admin?.isMainAdmin]);

  const loadCalls = useCallback(async () => {
    if (!hasAnyPermission("communications.history", "communications.calls")) return;
    try {
      const qs = search ? `?search=${encodeURIComponent(search)}` : "";
      const res = await adminFetch<{ calls: CallLogRow[] }>(`/api/admin/communications/calls${qs}`);
      setCalls(res.calls);
    } catch (err) {
      if (!isUnauthorizedError(err)) {
        // ignore quietly
      }
    }
  }, [search, hasAnyPermission]);

  useEffect(() => {
    loadConversations();
    loadCalls();
  }, [loadConversations, loadCalls]);

  useEffect(() => {
    const onRealtime = () => {
      loadConversations();
      if (activeConvId) loadThread(activeConvId);
    };
    window.addEventListener("ecs-admin-realtime", onRealtime);
    return () => window.removeEventListener("ecs-admin-realtime", onRealtime);
  }, [loadConversations, activeConvId, loadThread]);

  useEffect(() => {
    if (activeConvId) loadThread(activeConvId);
  }, [activeConvId, loadThread]);

  const handleTriggerSync = async () => {
    setSyncing(true);
    setBanner(null);
    try {
      const res = await adminFetch<{
        syncResult: { enabled: boolean; inboxSynced: number; sentSynced: number; error?: string };
      }>("/api/admin/communications/email/sync", { method: "POST" });
      if (!res.syncResult.enabled) {
        setBanner({
          type: "err",
          text: "Zoho Mail IMAP sync is currently disabled in backend environment (ZOHO_IMAP_ENABLED=false).",
        });
      } else if (res.syncResult.error) {
        setBanner({ type: "err", text: `Zoho IMAP sync error: ${res.syncResult.error}` });
      } else {
        setBanner({
          type: "ok",
          text: `Zoho Mail sync complete: ${res.syncResult.inboxSynced} inbox + ${res.syncResult.sentSynced} sent replies imported.`,
        });
      }
      await loadConversations();
      if (activeConvId) await loadThread(activeConvId);
    } catch (err) {
      setBanner({ type: "err", text: err instanceof Error ? err.message : "Sync failed." });
    } finally {
      setSyncing(false);
    }
  };

  const handleSendReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!thread || (!replyBody.trim() && !whatsappTemplate.trim())) return;
    setSending(true);
    setBanner(null);
    try {
      if (replyChannel === "email") {
        const res = await adminFetch<{ emailSent: boolean; deliveryMode?: "resend" | "local"; emailError?: string }>(
          "/api/admin/communications/email/send",
          {
            method: "POST",
            body: JSON.stringify({
              conversationId: thread.conversation.id,
              subject: replySubject || undefined,
              bodyText: replyBody,
            }),
          }
        );
        const msg = res.emailSent
          ? res.deliveryMode === "local"
            ? "Email reply saved and recorded in the local outbox."
            : "Email reply sent and saved."
          : `Saved to database, delivery warning: ${res.emailError}`;
        setBanner({ type: res.emailSent ? "ok" : "err", text: msg });
        if (res.emailSent) toast.success(msg);
        else toast.error(msg);
      } else {
        const res = await adminFetch<{ deliveryStatus: string; errorMessage?: string }>(
          "/api/admin/communications/whatsapp/send",
          {
            method: "POST",
            body: JSON.stringify({
              conversationId: thread.conversation.id,
              customerId: thread.conversation.customer_id,
              bodyText: replyBody,
              templateName: whatsappTemplate || undefined,
            }),
          }
        );
        const msg =
          res.deliveryStatus === "failed"
            ? `Saved locally; WhatsApp API warning: ${res.errorMessage}`
            : "WhatsApp message sent and saved.";
        setBanner({ type: res.deliveryStatus === "failed" ? "err" : "ok", text: msg });
        if (res.deliveryStatus === "failed") toast.error(msg);
        else toast.success(msg);
      }
      setReplyBody("");
      setWhatsappTemplate("");
      await Promise.all([loadThread(thread.conversation.id), loadConversations()]);
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : "Failed to send message.";
      setBanner({ type: "err", text: errMsg });
      toast.error(errMsg);
    } finally {
      setSending(false);
    }
  };

  const handleComposeNew = async (e: React.FormEvent) => {
    e.preventDefault();
    setSending(true);
    try {
      if (composeChannel === "email") {
        await adminFetch("/api/admin/communications/email/send", {
          method: "POST",
          body: JSON.stringify({
            toEmail: composeTo,
            subject: composeSubject,
            bodyText: composeBody,
          }),
        });
      } else {
        await adminFetch("/api/admin/communications/whatsapp/send", {
          method: "POST",
          body: JSON.stringify({
            toNumber: composeTo,
            bodyText: composeBody,
            templateName: composeTemplate || undefined,
          }),
        });
      }
      setShowCompose(false);
      setComposeTo("");
      setComposeSubject("");
      setComposeBody("");
      setComposeTemplate("");
      toast.success("Message sent and recorded.");
      await loadConversations();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to send message");
    } finally {
      setSending(false);
    }
  };

  const channelIcon = (ch: string) => {
    if (ch === "whatsapp") return <MessageCircle className="w-3.5 h-3.5 text-emerald-600" />;
    if (ch === "email" || ch === "quote_thread") return <Mail className="w-3.5 h-3.5 text-[#28ABE3]" />;
    if (ch === "phone") return <Phone className="w-3.5 h-3.5 text-amber-600" />;
    return <Globe className="w-3.5 h-3.5 text-indigo-600" />;
  };

  return (
    <AdminShell
      title="Centralized Customer Communication Centre"
      subtitle="Unified Email (Inbound Sync & Outbound), WhatsApp Business, Website Messages & Telephone Console."
      actions={
        <div className="flex flex-wrap items-center gap-2">
          {hasAnyPermission("reports.export", "communications.history") && (
            <ExportToolbar
              dataset="communications"
              filters={{
                search: search || undefined,
                channel: channelFilter || undefined,
                status: statusFilter || undefined,
              }}
              label="Export"
            />
          )}
          {hasPermission("communications.manage") && (
            <button
              type="button"
              onClick={handleTriggerSync}
              disabled={syncing}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-700 hover:bg-slate-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 text-[#28ABE3] ${syncing ? "animate-spin" : ""}`} />
              <span>Sync Zoho Mail</span>
            </button>
          )}
          {admin?.isMainAdmin && (
            <button
              type="button"
              onClick={() => {
                setEditingTemplateId(null);
                setTplForm({ category: "general_response", name: "", subjectTemplate: "", bodyTemplate: "" });
                setShowManageTemplates(true);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#102B4E]/20 bg-[#EAF1F8] text-xs font-bold text-[#102B4E] hover:bg-[#d8e8f5]"
            >
              <FileText className="w-3.5 h-3.5 text-[#28ABE3]" />
              <span>Manage Templates ({templates.length})</span>
            </button>
          )}
          {hasAnyPermission("communications.email", "communications.whatsapp") && (
            <button
              type="button"
              onClick={() => {
                setSelectedComposeTemplateId("");
                setComposeBody(buildDefaultMessageTemplate({ adminName: admin?.fullName }));
                setShowCompose(true);
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#102B4E] text-white text-xs font-bold hover:bg-[#0B203B]"
            >
              <Plus className="w-4 h-4 text-[#28ABE3]" />
              <span>New Message</span>
            </button>
          )}
        </div>
      }
    >
      <div className="space-y-4">
        {/* Top Mode Tabs */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setTab("inbox")}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-colors ${
              tab === "inbox"
                ? "bg-[#102B4E] text-white"
                : "bg-white border border-slate-200 text-slate-700 hover:bg-slate-50"
            }`}
          >
            Unified Messaging Inbox ({conversations.length})
          </button>
          <button
            type="button"
            onClick={() => setTab("calls")}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-colors flex items-center gap-1.5 ${
              tab === "calls"
                ? "bg-[#102B4E] text-white"
                : "bg-white border border-slate-200 text-slate-700 hover:bg-slate-50"
            }`}
          >
            <Phone className="w-3.5 h-3.5 text-[#28ABE3]" />
            <span>Telephone Calling &amp; Call History ({calls.length})</span>
          </button>
          {admin?.isMainAdmin && (
            <button
              type="button"
              onClick={() => {
                setEditingTemplateId(null);
                setTplForm({ category: "general_response", name: "", subjectTemplate: "", bodyTemplate: "" });
                setShowManageTemplates(true);
              }}
              className="px-4 py-2 rounded-xl text-xs font-bold bg-[#EAF1F8] text-[#102B4E] border border-blue-200 hover:bg-[#d8e8f5] flex items-center gap-1.5"
            >
              <FileText className="w-3.5 h-3.5 text-[#28ABE3]" />
              <span>Manage Message Templates ({templates.length})</span>
            </button>
          )}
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

        {tab === "calls" ? (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-5">
              <SoftPhonePanel
                defaultNumber={softPhoneTarget}
                customerId={softPhoneCustomerId}
                onCallSaved={loadCalls}
              />
            </div>
            <div className="lg:col-span-7 ecs-admin-card p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-slate-900">Telephone Call Records</h2>
                <button
                  type="button"
                  onClick={loadCalls}
                  className="text-xs font-semibold text-[#102B4E] hover:underline"
                >
                  Refresh
                </button>
              </div>
              <div className="space-y-2.5 max-h-[540px] overflow-y-auto ecs-admin-scrollbar">
                {calls.length === 0 ? (
                  <p className="text-xs text-slate-400">No call logs recorded yet.</p>
                ) : (
                  calls.map((c) => (
                    <div key={c.id} className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-1">
                      <div className="flex items-center justify-between">
                        <div className="font-bold text-slate-900">
                          {c.customer_name || c.to_number} ({c.direction})
                        </div>
                        <span className="px-2 py-0.5 rounded-full bg-blue-50 text-[#102B4E] font-semibold capitalize">
                          {c.status} • {formatDuration(c.duration_seconds)}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {c.from_number} → {c.to_number} • {formatDateTime(c.started_at)}
                        {c.admin_name ? ` • By ${c.admin_name}` : ""}
                      </div>
                      {c.outcome && <div className="text-slate-700 font-medium">Outcome: {c.outcome}</div>}
                      {c.notes && <div className="text-slate-600 bg-white p-2 rounded-lg border border-slate-100">{c.notes}</div>}
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            {/* Search & Filters */}
            <div className="ecs-admin-card p-3.5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 text-xs">
              <div className="relative lg:col-span-2">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search customer name, email, phone, subject..."
                  className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200"
                />
              </div>
              <select
                value={channelFilter}
                onChange={(e) => setChannelFilter(e.target.value)}
                className="rounded-xl border border-slate-200 px-3 py-2 bg-white"
              >
                <option value="">All Channels</option>
                <option value="email">Email</option>
                <option value="whatsapp">WhatsApp</option>
                <option value="website_message">Website Direct Message</option>
                <option value="quote_thread">Quote Enquiry Thread</option>
              </select>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="rounded-xl border border-slate-200 px-3 py-2 bg-white"
              >
                <option value="">All Statuses</option>
                {statuses.map((s) => (
                  <option key={s.code} value={s.code}>
                    {s.label}
                  </option>
                ))}
              </select>
              <div className="flex gap-1">
                <input
                  type="date"
                  value={fromDate}
                  onChange={(e) => setFromDate(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-2 py-2"
                />
                <input
                  type="date"
                  value={toDate}
                  onChange={(e) => setToDate(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-2 py-2"
                />
              </div>
            </div>

            {/* Split Inbox Layout */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 min-h-[420px] lg:h-[calc(100vh-13rem)]">
              {/* Conversation List */}
              <div className="lg:col-span-4 min-w-0 ecs-admin-card overflow-hidden flex flex-col max-h-[60vh] lg:max-h-none">
                <div className="p-3 border-b border-slate-100 text-xs font-bold text-slate-600">
                  Conversations ({conversations.length})
                </div>
                <div className="flex-1 overflow-y-auto ecs-admin-scrollbar divide-y divide-slate-100">
                  {conversations.length === 0 ? (
                    <div className="p-6 text-center text-xs text-slate-400">No matching conversations.</div>
                  ) : (
                    conversations.map((conv) => (
                      <button
                        key={conv.id}
                        type="button"
                        onClick={() => setActiveConvId(conv.id)}
                        className={`w-full text-left p-3.5 transition-colors space-y-1 ${
                          activeConvId === conv.id ? "bg-[#EAF1F8]" : "hover:bg-slate-50"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-900 truncate">
                            {channelIcon(conv.channel)}
                            <span>{conv.customer_name}</span>
                          </span>
                          {conv.unread_count > 0 && (
                            <span className="px-1.5 py-0.5 rounded-full bg-blue-600 text-white text-[10px] font-bold">
                              {conv.unread_count}
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] font-semibold text-slate-700 truncate">
                          {conv.subject || conv.channel.replace(/_/g, " ")}
                        </div>
                        <div className="text-[11px] text-slate-500 truncate">{conv.last_message_preview}</div>
                        <div className="flex items-center justify-between pt-1">
                          <StatusBadge code={conv.status} statuses={statuses} />
                          <span className="text-[10px] text-slate-400">{formatDateTime(conv.last_message_at)}</span>
                        </div>
                      </button>
                    ))
                  )}
                </div>
              </div>

              {/* Conversation Thread & Composer */}
              <div className="lg:col-span-8 min-w-0 ecs-admin-card p-4 sm:p-5 flex flex-col justify-between max-h-[75vh] lg:max-h-none">
                {!thread ? (
                  <div className="m-auto text-center text-xs text-slate-400 space-y-2">
                    <Mail className="w-8 h-8 mx-auto text-slate-300" />
                    <p>Select a customer conversation on the left to view full history and reply.</p>
                  </div>
                ) : (
                  <div className="flex flex-col h-full overflow-hidden space-y-4">
                    {/* Thread Header */}
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
                      <div>
                        <h3 className="text-sm font-extrabold text-slate-900">
                          {thread.conversation.customer_name}
                        </h3>
                        <p className="text-[11px] text-slate-500">
                          {thread.conversation.customer_email || "No email"} •{" "}
                          {thread.conversation.customer_phone || "No phone"} •{" "}
                          <span className="uppercase font-semibold">{thread.conversation.channel}</span>
                          {thread.conversation.last_handled_by_name
                            ? ` • Attended by: ${thread.conversation.last_handled_by_name}`
                            : ""}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={async () => {
                            await adminFetch(`/api/admin/communications/conversations/${thread.conversation.id}/attend`, {
                              method: "POST",
                            });
                            await Promise.all([loadThread(thread.conversation.id, true), loadConversations()]);
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#EAF1F8] text-[#102B4E] text-xs font-bold hover:bg-[#d8e8f5]"
                        >
                          <UserCheck className="w-3.5 h-3.5" />
                          <span>Log Myself</span>
                        </button>
                        {hasPermission("communications.delete") && (
                          <button
                            type="button"
                            onClick={async () => {
                              if (!confirm("Move this conversation to Trash?")) return;
                              await adminFetch(`/api/admin/communications/conversations/${thread.conversation.id}`, {
                                method: "DELETE",
                              });
                              setActiveConvId(null);
                              setThread(null);
                              await loadConversations();
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-red-50 text-red-700 text-xs font-bold hover:bg-red-100"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Delete</span>
                          </button>
                        )}
                        {thread.conversation.customer_phone && hasPermission("communications.calls") && (
                          <button
                            type="button"
                            onClick={() => {
                              setSoftPhoneTarget(thread.conversation.customer_phone || "");
                              setSoftPhoneCustomerId(thread.conversation.customer_id);
                              setTab("calls");
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold hover:bg-emerald-100"
                          >
                            <Phone className="w-3.5 h-3.5" />
                            <span>Call</span>
                          </button>
                        )}
                        <select
                          value={thread.conversation.status}
                          onChange={async (e) => {
                            await adminFetch(`/api/admin/communications/conversations/${thread.conversation.id}/status`, {
                              method: "PATCH",
                              body: JSON.stringify({ status: e.target.value }),
                            });
                            await Promise.all([loadThread(thread.conversation.id), loadConversations()]);
                          }}
                          className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs bg-white font-semibold"
                        >
                          {statuses.map((s) => (
                            <option key={s.code} value={s.code}>
                              {s.label}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    {/* Messages History */}
                    <div className="flex-1 overflow-y-auto ecs-admin-scrollbar space-y-3 pr-1">
                      {thread.messages.map((m) => {
                        const isOutbound = m.direction === "outbound";
                        return (
                          <div
                            key={m.id}
                            className={`flex flex-col ${isOutbound ? "items-end" : "items-start"}`}
                          >
                            <div
                              className={`max-w-[85%] rounded-2xl p-3.5 text-xs space-y-1 border ${
                                isOutbound
                                  ? "bg-[#102B4E] text-white border-[#102B4E]"
                                  : "bg-slate-50 text-slate-800 border-slate-200"
                              }`}
                            >
                              <div className="flex items-center justify-between gap-4 text-[10px] opacity-80">
                                <span className="font-bold uppercase">
                                  {m.channel} • {m.source_system.replace(/_/g, " ")}
                                  {m.sender_admin_name ? ` (${m.sender_admin_name})` : ""}
                                </span>
                                <span>{formatDateTime(m.sent_at)}</span>
                              </div>
                              {m.subject && <div className="font-bold text-[11px]">{m.subject}</div>}
                              <p className="whitespace-pre-wrap leading-relaxed">{m.body_text}</p>
                              <div className="text-[10px] opacity-75 text-right">
                                Status: {m.delivery_status}
                                {m.error_message ? ` — ${m.error_message}` : ""}
                              </div>
                            </div>
                          </div>
                        );
                      })}

                      <div className="pt-2">
                        <InternalNotesPanel
                          recordType="conversation"
                          recordId={thread.conversation.id}
                          customerId={thread.conversation.customer_id}
                          notes={thread.internalNotes}
                          onAdded={() => loadThread(thread.conversation.id)}
                        />
                      </div>
                    </div>

                    {/* Reply Composer */}
                    {hasAnyPermission("communications.email", "communications.whatsapp") && (
                      <form onSubmit={handleSendReply} className="border-t border-slate-200 pt-3 space-y-2">
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span className="font-bold text-slate-600">Reply via:</span>
                          {hasPermission("communications.email") && (
                            <button
                              type="button"
                              onClick={() => setReplyChannel("email")}
                              className={`px-3 py-1 rounded-lg font-semibold ${
                                replyChannel === "email" ? "bg-[#102B4E] text-white" : "bg-slate-100 text-slate-700"
                              }`}
                            >
                              Email
                            </button>
                          )}
                          {hasPermission("communications.whatsapp") && (
                            <button
                              type="button"
                              onClick={() => setReplyChannel("whatsapp")}
                              className={`px-3 py-1 rounded-lg font-semibold ${
                                replyChannel === "whatsapp" ? "bg-emerald-600 text-white" : "bg-slate-100 text-slate-700"
                              }`}
                            >
                              WhatsApp Business
                            </button>
                          )}
                        </div>

                        {templates.length > 0 && (
                          <select
                            value={selectedReplyTemplateId}
                            onChange={(e) => {
                              const tid = e.target.value;
                              setSelectedReplyTemplateId(tid);
                              if (!tid) {
                                setReplyBody("");
                                return;
                              }
                              const tpl = templates.find((t) => t.id === tid);
                              if (tpl) {
                                const rendered = renderMessageTemplate(tpl.body_template, {
                                  customerName: thread.conversation.customer_name,
                                  referenceCode: thread.conversation.quote_reference || thread.conversation.booking_reference,
                                  adminName: admin?.fullName,
                                });
                                setReplyBody(rendered);
                                if (tpl.subject_template && replyChannel === "email") {
                                  setReplySubject(
                                    renderMessageTemplate(tpl.subject_template, {
                                      customerName: thread.conversation.customer_name,
                                      referenceCode: thread.conversation.quote_reference || thread.conversation.booking_reference,
                                      adminName: admin?.fullName,
                                    })
                                  );
                                }
                              }
                            }}
                            className="w-full rounded-xl border border-slate-200 px-3 py-1.5 text-xs bg-white"
                          >
                            <option value="">Select a message template (optional)...</option>
                            {templates.map((t) => (
                              <option key={t.id} value={t.id}>
                                {t.name}
                              </option>
                            ))}
                          </select>
                        )}
                        {replyChannel === "email" && (
                          <input
                            type="text"
                            value={replySubject}
                            onChange={(e) => setReplySubject(e.target.value)}
                            placeholder={`Subject (default: Re: ${thread.conversation.subject || "Enquiry"})`}
                            className="w-full rounded-xl border border-slate-200 px-3 py-1.5 text-xs"
                          />
                        )}
                        {replyChannel === "whatsapp" && (
                          <input
                            type="text"
                            value={whatsappTemplate}
                            onChange={(e) => setWhatsappTemplate(e.target.value)}
                            placeholder="Optional Approved WhatsApp Template Name (required if outside 24h window)"
                            className="w-full rounded-xl border border-slate-200 px-3 py-1.5 text-xs"
                          />
                        )}
                        <div className="flex gap-2">
                          {templates.length > 0 && (
              <select
                value={selectedComposeTemplateId}
                onChange={(e) => {
                  const tid = e.target.value;
                  setSelectedComposeTemplateId(tid);
                  if (!tid) {
                    setComposeBody("");
                    return;
                  }
                  const tpl = templates.find((t) => t.id === tid);
                  if (tpl) {
                    setComposeBody(renderMessageTemplate(tpl.body_template, { adminName: admin?.fullName }));
                    if (tpl.subject_template && composeChannel === "email") {
                      setComposeSubject(renderMessageTemplate(tpl.subject_template, { adminName: admin?.fullName }));
                    }
                  }
                }}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 bg-white"
              >
                <option value="">Select a message template (optional)...</option>
                {templates.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            )}
            <textarea
                            rows={2}
                            value={replyBody}
                            onChange={(e) => setReplyBody(e.target.value)}
                            placeholder={`Write ${replyChannel} reply...`}
                            className="flex-1 rounded-xl border border-slate-300 p-2.5 text-xs focus:outline-none focus:border-[#102B4E]"
                          />
                          <button
                            type="submit"
                            disabled={sending}
                            className="px-4 rounded-xl bg-[#102B4E] text-white text-xs font-bold hover:bg-[#0B203B] disabled:opacity-50 inline-flex items-center gap-1.5"
                          >
                            <Send className="w-3.5 h-3.5 text-[#28ABE3]" />
                            <span>{sending ? "Sending" : "Send"}</span>
                          </button>
                        </div>
                      </form>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Compose New Email / WhatsApp Modal */}
      {showCompose && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50">
          <form onSubmit={handleComposeNew} className="w-full max-w-md bg-white rounded-3xl p-6 space-y-3 shadow-2xl text-xs">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h2 className="text-base font-extrabold text-slate-900">Compose Customer Message</h2>
              <button type="button" onClick={() => setShowCompose(false)}>
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setComposeChannel("email")}
                className={`flex-1 py-2 rounded-xl font-bold ${
                  composeChannel === "email" ? "bg-[#102B4E] text-white" : "bg-slate-100 text-slate-700"
                }`}
              >
                Email
              </button>
              <button
                type="button"
                onClick={() => setComposeChannel("whatsapp")}
                className={`flex-1 py-2 rounded-xl font-bold ${
                  composeChannel === "whatsapp" ? "bg-emerald-600 text-white" : "bg-slate-100 text-slate-700"
                }`}
              >
                WhatsApp
              </button>
            </div>
            <input
              required
              placeholder={composeChannel === "email" ? "Customer Email Address *" : "Customer Phone (+44...) *"}
              value={composeTo}
              onChange={(e) => setComposeTo(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2"
            />
            {composeChannel === "email" ? (
              <input
                required
                placeholder="Subject *"
                value={composeSubject}
                onChange={(e) => setComposeSubject(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2"
              />
            ) : (
              <input
                placeholder="Approved WhatsApp Template Name (if initiating conversation)"
                value={composeTemplate}
                onChange={(e) => setComposeTemplate(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2"
              />
            )}
            {templates.length > 0 && (
              <select
                value={selectedComposeTemplateId}
                onChange={(e) => {
                  const tid = e.target.value;
                  setSelectedComposeTemplateId(tid);
                  if (!tid) {
                    setComposeBody("");
                    return;
                  }
                  const tpl = templates.find((t) => t.id === tid);
                  if (tpl) {
                    setComposeBody(renderMessageTemplate(tpl.body_template, { adminName: admin?.fullName }));
                    if (tpl.subject_template && composeChannel === "email") {
                      setComposeSubject(renderMessageTemplate(tpl.subject_template, { adminName: admin?.fullName }));
                    }
                  }
                }}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 bg-white"
              >
                <option value="">Select a message template (optional)...</option>
                {templates.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            )}
            <textarea
              rows={4}
              required={!composeTemplate}
              placeholder="Message body..."
              value={composeBody}
              onChange={(e) => setComposeBody(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2"
            />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setShowCompose(false)} className="px-4 py-2 rounded-xl border border-slate-200">
                Cancel
              </button>
              <button type="submit" disabled={sending} className="px-5 py-2 rounded-xl bg-[#102B4E] text-white font-bold">
                {sending ? "Sending..." : "Send Message"}
              </button>
            </div>
          </form>
        </div>
      )}
      {/* Manage Message Templates Modal (Main Administrator Only) */}
      {showManageTemplates && admin?.isMainAdmin && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50">
          <div className="w-full max-w-2xl bg-white rounded-3xl p-6 space-y-4 shadow-2xl max-h-[90vh] overflow-y-auto ecs-admin-scrollbar text-xs">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h2 className="text-base font-extrabold text-slate-900">Manage Customer Message Templates</h2>
                <p className="text-[11px] text-slate-500">Main Administrators can add, edit, and remove templates used across the portal.</p>
              </div>
              <button type="button" onClick={() => setShowManageTemplates(false)}>
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="space-y-2 max-h-60 overflow-y-auto ecs-admin-scrollbar">
              {templates.map((t) => (
                <div key={t.id} className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-start justify-between gap-3">
                  <div className="space-y-1 min-w-0">
                    <div className="font-bold text-slate-900">{t.name}</div>
                    <div className="text-[11px] text-slate-500 capitalize">{t.category.replace(/_/g, " ")}</div>
                    <p className="text-slate-600 line-clamp-2 whitespace-pre-wrap break-words">{t.body_template}</p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingTemplateId(t.id);
                        setTplForm({
                          category: t.category,
                          name: t.name,
                          subjectTemplate: t.subject_template || "",
                          bodyTemplate: t.body_template,
                        });
                      }}
                      className="px-2.5 py-1 rounded-lg bg-[#EAF1F8] text-[#102B4E] font-bold hover:bg-[#d8e8f5]"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        if (!confirm(`Permanently delete template "${t.name}"?`)) return;
                        try {
                          await adminFetch(`/api/admin/communications/templates/${t.id}`, { method: "DELETE" });
                          if (editingTemplateId === t.id) {
                            setEditingTemplateId(null);
                            setTplForm({ category: "general_response", name: "", subjectTemplate: "", bodyTemplate: "" });
                          }
                          toast.success(`Template "${t.name}" deleted.`);
                          await loadConversations();
                        } catch (err) {
                          toast.error(err instanceof Error ? err.message : "Failed to delete template.");
                        }
                      }}
                      className="p-1.5 rounded-lg bg-red-50 text-red-700 hover:bg-red-100"
                      title="Delete template"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                try {
                  if (editingTemplateId) {
                    await adminFetch(`/api/admin/communications/templates/${editingTemplateId}`, {
                      method: "PATCH",
                      body: JSON.stringify(tplForm),
                    });
                    toast.success(`Template "${tplForm.name}" updated.`);
                  } else {
                    await adminFetch("/api/admin/communications/templates", {
                      method: "POST",
                      body: JSON.stringify(tplForm),
                    });
                    toast.success(`Template "${tplForm.name}" created.`);
                  }
                  setEditingTemplateId(null);
                  setTplForm({ category: "general_response", name: "", subjectTemplate: "", bodyTemplate: "" });
                  await loadConversations();
                } catch (err) {
                  toast.error(err instanceof Error ? err.message : "Failed to save template.");
                }
              }}
              className="space-y-2.5 border-t border-slate-100 pt-3"
            >
              <div className="font-bold text-slate-800">
                {editingTemplateId ? "Edit Selected Template" : "Add New Template"}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <select
                  value={tplForm.category}
                  onChange={(e) => setTplForm({ ...tplForm, category: e.target.value })}
                  className="rounded-xl border border-slate-300 px-3 py-2 bg-white"
                >
                  <option value="quote_acknowledgement">Quote Acknowledgement</option>
                  <option value="quote_follow_up">Quote Follow-Up</option>
                  <option value="booking_confirmation">Booking Confirmation</option>
                  <option value="booking_update">Booking Update</option>
                  <option value="follow_up">Customer Follow-Up</option>
                  <option value="payment_reminder">Payment Reminder</option>
                  <option value="general_response">General Response</option>
                </select>
                <input
                  required
                  placeholder="Template Name *"
                  value={tplForm.name}
                  onChange={(e) => setTplForm({ ...tplForm, name: e.target.value })}
                  className="rounded-xl border border-slate-300 px-3 py-2"
                />
              </div>
              <input
                placeholder="Optional Email Subject Template"
                value={tplForm.subjectTemplate}
                onChange={(e) => setTplForm({ ...tplForm, subjectTemplate: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2"
              />
              <textarea
                rows={4}
                required
                placeholder="Template body (placeholders: {customer_name}, {reference}, {service_type}, {quoted_amount}, {preferred_date}, {admin_name})"
                value={tplForm.bodyTemplate}
                onChange={(e) => setTplForm({ ...tplForm, bodyTemplate: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2"
              />
              <div className="flex justify-end gap-2">
                {editingTemplateId && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingTemplateId(null);
                      setTplForm({ category: "general_response", name: "", subjectTemplate: "", bodyTemplate: "" });
                    }}
                    className="px-4 py-2 rounded-xl border border-slate-200 font-semibold"
                  >
                    Cancel
                  </button>
                )}
                <button type="submit" className="px-4 py-2 rounded-xl bg-[#102B4E] text-white font-bold">
                  {editingTemplateId ? "Save Changes" : "Save Template"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </AdminShell>
  );
}
