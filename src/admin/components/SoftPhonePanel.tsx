"use client";

import React, { useEffect, useRef, useState } from "react";
import { Device, Call } from "@twilio/voice-sdk";
import { Phone, PhoneCall, PhoneOff, Mic, MicOff, AlertCircle, CheckCircle2 } from "lucide-react";
import { adminFetch } from "../utils/api";

export function SoftPhonePanel({
  defaultNumber = "",
  customerId,
  quoteRequestId,
  bookingId,
  onCallSaved,
}: {
  defaultNumber?: string;
  customerId?: string;
  quoteRequestId?: string;
  bookingId?: string;
  onCallSaved?: () => void;
}) {
  const [phoneNumber, setPhoneNumber] = useState(defaultNumber);
  const [callState, setCallState] = useState<"idle" | "connecting" | "ringing" | "connected" | "error">("idle");
  const [statusMessage, setStatusMessage] = useState("Ready to call from browser");
  const [muted, setMuted] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [notes, setNotes] = useState("");
  const [outcome, setOutcome] = useState("Answered - Discussed Requirements");
  const [recordingConsent, setRecordingConsent] = useState(false);
  const [activeCallLogId, setActiveCallLogId] = useState<string | null>(null);
  const [sdkAvailable, setSdkAvailable] = useState<boolean>(true);

  const deviceRef = useRef<Device | null>(null);
  const activeCallRef = useRef<Call | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    if (defaultNumber) setPhoneNumber(defaultNumber);
  }, [defaultNumber]);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
      deviceRef.current?.destroy();
    };
  }, []);

  const ensureDevice = async (): Promise<Device | null> => {
    if (deviceRef.current) return deviceRef.current;
    try {
      const tokenRes = await adminFetch<{ token: string; identity: string }>(
        "/api/admin/communications/calls/voice-token"
      );
      const device = new Device(tokenRes.token, { logLevel: 1 });
      device.on("incoming", (call) => {
        activeCallRef.current = call;
        setCallState("ringing");
        setStatusMessage(`Incoming call from ${call.parameters?.From || "Customer"}`);
        call.accept();
      });
      await device.register();
      deviceRef.current = device;
      setSdkAvailable(true);
      return device;
    } catch (err) {
      setSdkAvailable(false);
      setStatusMessage(
        err instanceof Error
          ? err.message
          : "Twilio Voice SDK unavailable; you can still log calls manually."
      );
      return null;
    }
  };

  const startCall = async () => {
    if (!phoneNumber.trim()) return;
    setCallState("connecting");
    setElapsedSec(0);
    setStatusMessage("Connecting via Twilio Programmable Voice...");

    const device = await ensureDevice();
    if (!device) {
      setCallState("error");
      return;
    }

    try {
      const call = await device.connect({ params: { To: phoneNumber.trim() } });
      activeCallRef.current = call;

      const sid = call.parameters?.CallSid;
      const logRes = await adminFetch<{ call: { id: string } }>("/api/admin/communications/calls", {
        method: "POST",
        body: JSON.stringify({
          customerId,
          quoteRequestId,
          bookingId,
          toNumber: phoneNumber.trim(),
          twilioCallSid: sid,
          mode: "browser_sdk",
          recordingConsentConfirmed: recordingConsent,
        }),
      });
      setActiveCallLogId(logRes.call.id);

      call.on("ringing", () => {
        setCallState("ringing");
        setStatusMessage(`Ringing ${phoneNumber}...`);
      });

      call.on("accept", () => {
        setCallState("connected");
        setStatusMessage(`Connected to ${phoneNumber}`);
        timerRef.current = setInterval(() => setElapsedSec((s) => s + 1), 1000);
      });

      call.on("disconnect", async () => {
        if (timerRef.current) clearInterval(timerRef.current);
        setCallState("idle");
        setStatusMessage("Call completed");
        if (logRes.call.id) {
          await adminFetch(`/api/admin/communications/calls/${logRes.call.id}`, {
            method: "PATCH",
            body: JSON.stringify({ status: "completed", outcome, notes }),
          }).catch(() => {});
          onCallSaved?.();
        }
      });

      call.on("error", (err) => {
        if (timerRef.current) clearInterval(timerRef.current);
        setCallState("error");
        setStatusMessage(err.message || "Call failed");
      });
    } catch (err) {
      setCallState("error");
      setStatusMessage(err instanceof Error ? err.message : "Could not place call");
    }
  };

  const hangup = () => {
    activeCallRef.current?.disconnect();
    if (timerRef.current) clearInterval(timerRef.current);
    setCallState("idle");
  };

  const toggleMute = () => {
    if (activeCallRef.current) {
      const next = !muted;
      activeCallRef.current.mute(next);
      setMuted(next);
    }
  };

  const saveManualOrCallNotes = async () => {
    if (!phoneNumber.trim()) return;
    if (activeCallLogId) {
      await adminFetch(`/api/admin/communications/calls/${activeCallLogId}`, {
        method: "PATCH",
        body: JSON.stringify({ outcome, notes }),
      });
    } else {
      await adminFetch("/api/admin/communications/calls", {
        method: "POST",
        body: JSON.stringify({
          customerId,
          quoteRequestId,
          bookingId,
          toNumber: phoneNumber.trim(),
          mode: "manual_log",
          outcome,
          notes,
          durationSeconds: elapsedSec,
          recordingConsentConfirmed: recordingConsent,
        }),
      });
    }
    setNotes("");
    setStatusMessage("Call record saved to Supabase.");
    onCallSaved?.();
  };

  return (
    <div className="ecs-admin-card p-5 space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-[#102B4E] text-white flex items-center justify-center">
            <Phone className="w-4 h-4 text-[#28ABE3]" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-slate-900">Twilio Browser Softphone</h3>
            <p className="text-xs text-slate-500">{statusMessage}</p>
          </div>
        </div>
        {callState === "connected" && (
          <span className="px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 text-xs font-mono font-bold">
            {Math.floor(elapsedSec / 60)}:{String(elapsedSec % 60).padStart(2, "0")}
          </span>
        )}
      </div>

      {!sdkAvailable && (
        <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-800 flex items-start gap-2">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>Configure Twilio Voice env vars on Render to enable live browser audio. Manual call logging remains active below.</span>
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        <input
          type="tel"
          value={phoneNumber}
          onChange={(e) => setPhoneNumber(e.target.value)}
          placeholder="+44 7000 000000"
          className="flex-1 min-w-[200px] px-3.5 py-2 rounded-xl border border-slate-300 text-sm focus:outline-none focus:border-[#102B4E]"
        />
        {callState === "idle" || callState === "error" ? (
          <button
            type="button"
            onClick={startCall}
            disabled={!phoneNumber.trim()}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold disabled:opacity-50"
          >
            <PhoneCall className="w-4 h-4" />
            <span>Call Now</span>
          </button>
        ) : (
          <>
            <button
              type="button"
              onClick={toggleMute}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold"
            >
              {muted ? <MicOff className="w-4 h-4 text-red-600" /> : <Mic className="w-4 h-4" />}
              <span>{muted ? "Unmute" : "Mute"}</span>
            </button>
            <button
              type="button"
              onClick={hangup}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold"
            >
              <PhoneOff className="w-4 h-4" />
              <span>Hang Up</span>
            </button>
          </>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
        <div>
          <label className="block font-semibold text-slate-700 mb-1">Call Outcome</label>
          <select
            value={outcome}
            onChange={(e) => setOutcome(e.target.value)}
            className="w-full rounded-xl border border-slate-300 px-3 py-2 bg-white"
          >
            <option>Answered - Discussed Requirements</option>
            <option>Answered - Quote Accepted</option>
            <option>Answered - Booking Confirmed</option>
            <option>Voicemail Left</option>
            <option>No Answer</option>
            <option>Follow-up Requested</option>
          </select>
        </div>
        <div className="flex items-end pb-2">
          <label className="inline-flex items-center gap-2 text-xs text-slate-600">
            <input
              type="checkbox"
              checked={recordingConsent}
              onChange={(e) => setRecordingConsent(e.target.checked)}
              className="rounded border-slate-300"
            />
            <span>Customer informed of call recording consent</span>
          </label>
        </div>
      </div>

      <div className="space-y-2">
        <textarea
          rows={2}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Call conversation notes..."
          className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs focus:outline-none focus:border-[#102B4E]"
        />
        <button
          type="button"
          onClick={saveManualOrCallNotes}
          disabled={!phoneNumber.trim()}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#102B4E] text-white text-xs font-semibold hover:bg-[#0B203B] disabled:opacity-50"
        >
          <CheckCircle2 className="w-3.5 h-3.5 text-[#28ABE3]" />
          <span>Save Call Record & Notes</span>
        </button>
      </div>
    </div>
  );
}
