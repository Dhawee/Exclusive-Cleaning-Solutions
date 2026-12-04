"use client";

import React, { useState } from "react";
import { Lock, CalendarClock, CheckCircle2, Plus } from "lucide-react";
import { InternalNoteEntry } from "../types";
import { adminFetch } from "../utils/api";
import { useAdminAuth } from "../utils/auth";
import { formatDateTime } from "../utils/formatters";

export function InternalNotesPanel({
  recordType,
  recordId,
  customerId,
  notes,
  onAdded,
}: {
  recordType: "customer" | "quote" | "booking" | "conversation";
  recordId: string;
  customerId?: string | null;
  notes: InternalNoteEntry[];
  onAdded: () => void;
}) {
  const { hasPermission } = useAdminAuth();
  const canAdd = hasPermission("workflows.notes");
  const [noteText, setNoteText] = useState("");
  const [isFollowUp, setIsFollowUp] = useState(false);
  const [followUpDueAt, setFollowUpDueAt] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!noteText.trim()) return;
    setSaving(true);
    setError("");
    try {
      await adminFetch("/api/admin/workflows/notes", {
        method: "POST",
        body: JSON.stringify({
          recordType,
          recordId,
          customerId: customerId || null,
          noteText,
          isFollowUp,
          followUpDueAt: isFollowUp && followUpDueAt ? new Date(followUpDueAt).toISOString() : null,
        }),
      });
      setNoteText("");
      setIsFollowUp(false);
      setFollowUpDueAt("");
      onAdded();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to add internal note");
    } finally {
      setSaving(false);
    }
  };

  const handleCompleteFollowUp = async (noteId: string) => {
    try {
      await adminFetch(`/api/admin/workflows/notes/${noteId}/complete`, { method: "POST" });
      onAdded();
    } catch {
      // ignore
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-amber-800">
          <Lock className="w-3.5 h-3.5 text-amber-600" />
          <span>Internal Admin Notes (Never Sent to Customer)</span>
        </div>
      </div>

      {canAdd && (
        <form onSubmit={handleAdd} className="space-y-2 bg-amber-50/70 p-3 rounded-xl border border-amber-200">
          {error && <div className="text-xs text-red-600">{error}</div>}
          <textarea
            rows={2}
            value={noteText}
            onChange={(e) => setNoteText(e.target.value)}
            placeholder="Write an internal note or follow-up reminder..."
            className="w-full rounded-lg border border-amber-200 bg-white px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-amber-400"
          />
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="inline-flex items-center gap-1.5 text-xs text-slate-700">
              <input
                type="checkbox"
                checked={isFollowUp}
                onChange={(e) => setIsFollowUp(e.target.checked)}
                className="rounded border-amber-300"
              />
              <CalendarClock className="w-3.5 h-3.5 text-amber-700" />
              <span>Follow-up reminder</span>
            </label>
            {isFollowUp && (
              <input
                type="datetime-local"
                value={followUpDueAt}
                onChange={(e) => setFollowUpDueAt(e.target.value)}
                className="rounded-lg border border-amber-200 bg-white px-2 py-1 text-xs"
              />
            )}
            <button
              type="submit"
              disabled={saving || !noteText.trim()}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#102B4E] text-white text-xs font-semibold hover:bg-[#0B203B] disabled:opacity-50"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{saving ? "Saving..." : "Save Note"}</span>
            </button>
          </div>
        </form>
      )}

      <div className="space-y-2 max-h-56 overflow-y-auto ecs-admin-scrollbar pr-1">
        {notes.length === 0 ? (
          <p className="text-xs text-slate-400 italic">No internal notes added yet.</p>
        ) : (
          notes.map((n) => (
            <div key={n.id} className="p-3 rounded-xl bg-amber-50/40 border border-amber-200/70 text-xs space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-slate-800">{n.author_name || "Administrator"}</span>
                <span className="text-[11px] text-slate-400">{formatDateTime(n.created_at)}</span>
              </div>
              <p className="text-slate-700 whitespace-pre-wrap">{n.note_text}</p>
              {n.is_follow_up && (
                <div className="pt-1 flex items-center justify-between text-[11px]">
                  <span className="text-amber-800 font-medium">
                    Follow-up due: {n.follow_up_due_at ? formatDateTime(n.follow_up_due_at) : "Anytime"}
                  </span>
                  {n.follow_up_completed_at ? (
                    <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold">
                      <CheckCircle2 className="w-3 h-3" /> Completed
                    </span>
                  ) : (
                    canAdd && (
                      <button
                        type="button"
                        onClick={() => handleCompleteFollowUp(n.id)}
                        className="text-[#102B4E] underline font-semibold hover:text-[#28ABE3]"
                      >
                        Mark Complete
                      </button>
                    )
                  )}
                </div>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
}
