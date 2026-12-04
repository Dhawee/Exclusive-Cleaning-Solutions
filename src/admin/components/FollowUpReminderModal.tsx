"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { CalendarClock, CheckCircle2, Clock, ExternalLink, Volume2, VolumeX, X } from "lucide-react";
import { adminFetch, isUnauthorizedError } from "../utils/api";
import { useAdminAuth } from "../utils/auth";
import { formatDateTime, formatHumanResourceType, getResourceLink } from "../utils/formatters";

interface DueReminder {
  id: string;
  record_type: string;
  record_id: string;
  customer_id: string | null;
  note_text: string;
  follow_up_due_at: string;
  author_name: string | null;
  customer_name: string | null;
  record_reference: string | null;
}

const SNOOZE_MS = 5 * 60 * 1000; // 5 minutes

export function FollowUpReminderModal() {
  const { admin } = useAdminAuth();
  const [dueReminders, setDueReminders] = useState<DueReminder[]>([]);
  const [visible, setVisible] = useState(false);
  const [completingId, setCompletingId] = useState<string | null>(null);
  const [audioBlocked, setAudioBlocked] = useState(false);
  const [muted, setMuted] = useState(false);

  const audioCtxRef = useRef<AudioContext | null>(null);
  const lastChimeAtRef = useRef<number>(0);

  const storageKey = admin ? `ecs_followup_snooze_${admin.id}` : "ecs_followup_snooze";

  const ensureAudioContext = useCallback(async (): Promise<AudioContext | null> => {
    if (typeof window === "undefined") return null;
    const AudioCtx =
      window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    if (!audioCtxRef.current) {
      audioCtxRef.current = new AudioCtx();
    }
    if (audioCtxRef.current.state === "suspended") {
      try {
        await audioCtxRef.current.resume();
      } catch {
        // Autoplay blocked until user gesture
      }
    }
    const isBlocked = audioCtxRef.current.state !== "running";
    setAudioBlocked(isBlocked);
    return isBlocked ? null : audioCtxRef.current;
  }, []);

  const playReminderChime = useCallback(async () => {
    if (muted) return;
    const now = Date.now();
    // Prevent overlapping chimes if multiple reminders or rapid re-renders occur
    if (now - lastChimeAtRef.current < 3000) return;

    const ctx = await ensureAudioContext();
    if (!ctx) return;

    lastChimeAtRef.current = now;
    try {
      const start = ctx.currentTime;
      // Subtle, professional two-note soft chime (C6 -> E6)
      const notes = [
        { freq: 1046.5, offset: 0, duration: 0.16 },
        { freq: 1318.5, offset: 0.14, duration: 0.24 },
      ];
      for (const n of notes) {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(n.freq, start + n.offset);
        gain.gain.setValueAtTime(0.0001, start + n.offset);
        gain.gain.exponentialRampToValueAtTime(0.08, start + n.offset + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + n.offset + n.duration);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(start + n.offset);
        osc.stop(start + n.offset + n.duration + 0.02);
      }
    } catch {
      // Ignore Web Audio errors gracefully
    }
  }, [ensureAudioContext, muted]);

  // Unlock browser audio on first user interaction anywhere in the admin portal
  useEffect(() => {
    if (typeof window === "undefined") return;
    const unlock = () => {
      ensureAudioContext();
    };
    window.addEventListener("pointerdown", unlock, { passive: true });
    window.addEventListener("keydown", unlock, { passive: true });
    return () => {
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("keydown", unlock);
    };
  }, [ensureAudioContext]);

  const getSnoozeMap = useCallback((): Record<string, number> => {
    if (typeof window === "undefined") return {};
    try {
      const raw = window.localStorage.getItem(storageKey);
      return raw ? (JSON.parse(raw) as Record<string, number>) : {};
    } catch {
      return {};
    }
  }, [storageKey]);

  const setSnoozeFor = useCallback(
    (ids: string[]) => {
      if (typeof window === "undefined") return;
      const map = getSnoozeMap();
      const now = Date.now();
      for (const id of ids) {
        map[id] = now;
      }
      window.localStorage.setItem(storageKey, JSON.stringify(map));
    },
    [getSnoozeMap, storageKey]
  );

  const checkDueReminders = useCallback(async () => {
    if (!admin) return;
    try {
      const res = await adminFetch<{ reminders: DueReminder[] }>("/api/admin/workflows/reminders/due");
      const reminders = res.reminders || [];
      setDueReminders(reminders);

      if (reminders.length === 0) {
        setVisible(false);
        return;
      }

      const snoozeMap = getSnoozeMap();
      const now = Date.now();
      const shouldPopup = reminders.some((r) => !snoozeMap[r.id] || now - snoozeMap[r.id] >= SNOOZE_MS);
      if (shouldPopup) {
        setVisible(true);
        playReminderChime();
      }
    } catch (err) {
      if (!isUnauthorizedError(err)) {
        // Ignore transient network errors during background polling
      }
    }
  }, [admin, getSnoozeMap, playReminderChime]);

  useEffect(() => {
    if (!admin) return;
    checkDueReminders();
    const interval = setInterval(checkDueReminders, 30 * 1000);
    const onRealtime = () => checkDueReminders();
    window.addEventListener("ecs-admin-realtime", onRealtime);
    return () => {
      clearInterval(interval);
      window.removeEventListener("ecs-admin-realtime", onRealtime);
    };
  }, [admin, checkDueReminders]);

  const handleComplete = async (id: string) => {
    setCompletingId(id);
    try {
      await adminFetch(`/api/admin/workflows/notes/${id}/complete`, { method: "POST" });
      const remaining = dueReminders.filter((r) => r.id !== id);
      setDueReminders(remaining);
      if (remaining.length === 0) {
        setVisible(false);
      }
    } catch {
      // ignore
    } finally {
      setCompletingId(null);
    }
  };

  const handleSnoozeAll = () => {
    setSnoozeFor(dueReminders.map((r) => r.id));
    setVisible(false);
  };

  if (!visible || dueReminders.length === 0) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/55">
      <div className="w-full max-w-lg bg-white rounded-3xl p-5 sm:p-6 shadow-2xl border border-amber-200 space-y-4 text-xs max-h-[90vh] flex flex-col">
        <div className="flex items-start justify-between border-b border-slate-100 pb-3 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-amber-100 text-amber-800 flex items-center justify-center shrink-0">
              <CalendarClock className="w-5 h-5" />
            </div>
            <div>
              <div className="text-[11px] uppercase tracking-wider font-bold text-amber-700">
                Follow-Up Reminder Due
              </div>
              <h2 className="text-base font-extrabold text-slate-900">
                {dueReminders.length} Scheduled Follow-Up{dueReminders.length === 1 ? "" : "s"}
              </h2>
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={async () => {
                if (audioBlocked) {
                  await ensureAudioContext();
                  playReminderChime();
                } else {
                  setMuted((m) => !m);
                }
              }}
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border text-[11px] font-semibold ${
                audioBlocked
                  ? "bg-amber-50 border-amber-300 text-amber-900"
                  : muted
                    ? "bg-slate-100 border-slate-200 text-slate-500"
                    : "bg-blue-50 border-blue-200 text-[#102B4E]"
              }`}
              title={audioBlocked ? "Click to enable reminder sound" : muted ? "Unmute reminder chime" : "Mute reminder chime"}
            >
              {muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
              <span>{audioBlocked ? "Enable Sound" : muted ? "Muted" : "Sound On"}</span>
            </button>
            <button
              type="button"
              onClick={handleSnoozeAll}
              className="p-1.5 rounded-xl hover:bg-slate-100 text-slate-500"
              title="Dismiss for 5 minutes"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {audioBlocked && (
          <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-[11px] flex items-center justify-between gap-2 shrink-0">
            <span>Browser audio requires one click before playing reminder chimes.</span>
            <button
              type="button"
              onClick={async () => {
                await ensureAudioContext();
                playReminderChime();
              }}
              className="px-2.5 py-1 rounded-lg bg-amber-600 text-white font-bold shrink-0"
            >
              Enable Sound
            </button>
          </div>
        )}

        <div className="space-y-2.5 overflow-y-auto ecs-admin-scrollbar pr-1 flex-1">
          {dueReminders.map((r) => {
            const linkHref = getResourceLink(r.record_type, r.record_id);
            return (
              <div key={r.id} className="p-3.5 rounded-2xl bg-amber-50/70 border border-amber-200 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="font-bold text-slate-900">
                    {r.customer_name || "Customer"}{" "}
                    {r.record_reference ? `(${r.record_reference})` : `(${formatHumanResourceType(r.record_type)})`}
                  </div>
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-800">
                    <Clock className="w-3 h-3" />
                    <span>Due: {formatDateTime(r.follow_up_due_at)}</span>
                  </span>
                </div>
                <p className="text-slate-800 bg-white p-2.5 rounded-xl border border-amber-100 whitespace-pre-wrap break-words">
                  {r.note_text}
                </p>
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  {linkHref ? (
                    <Link
                      href={linkHref}
                      onClick={handleSnoozeAll}
                      className="inline-flex items-center gap-1 font-bold text-[#102B4E] hover:text-[#28ABE3] hover:underline"
                    >
                      <span>Open Record</span>
                      <ExternalLink className="w-3 h-3" />
                    </Link>
                  ) : (
                    <span />
                  )}
                  <button
                    type="button"
                    disabled={completingId === r.id}
                    onClick={() => handleComplete(r.id)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-600 text-white font-bold hover:bg-emerald-700 disabled:opacity-50"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>{completingId === r.id ? "Completing..." : "Mark Complete"}</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 text-[11px] text-slate-500 shrink-0">
          <span>Incomplete reminders reappear with a chime every 5 minutes until marked complete.</span>
          <button
            type="button"
            onClick={handleSnoozeAll}
            className="px-3.5 py-1.5 rounded-xl border border-slate-300 bg-white text-slate-700 font-bold hover:bg-slate-50"
          >
            Remind in 5 mins
          </button>
        </div>
      </div>
    </div>
  );
}
