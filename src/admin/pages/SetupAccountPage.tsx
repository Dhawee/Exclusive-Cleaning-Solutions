"use client";

import React, { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { ShieldCheck, CheckCircle2, AlertCircle, Loader2 } from "lucide-react";
import { adminFetch } from "../utils/api";
import "../styles/admin.css";

function SetupAccountInner() {
  const params = useSearchParams();
  const token = params.get("token") || "";
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (!token) {
      setError("Missing invitation token in URL.");
      return;
    }
    if (password !== confirm) {
      setError("Passwords do not match.");
      return;
    }
    setLoading(true);
    try {
      await adminFetch("/api/admin/auth/activate-account", {
        method: "POST",
        body: JSON.stringify({ token, password }),
      });
      setDone(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to activate account.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="ecs-admin-root min-h-screen flex items-center justify-center p-4 bg-gradient-to-br from-[#0B1F3A] via-[#102B4E] to-[#0A1C36]">
      <div className="w-full max-w-md bg-white rounded-3xl shadow-2xl border border-slate-200 p-8 space-y-6">
        <div className="text-center space-y-2">
          <div className="w-12 h-12 rounded-2xl bg-[#EAF1F8] text-[#102B4E] flex items-center justify-center mx-auto">
            <ShieldCheck className="w-6 h-6 text-[#28ABE3]" />
          </div>
          <h1 className="text-xl font-extrabold text-slate-900">Activate Administrator Account</h1>
          <p className="text-xs text-slate-500">Set a strong password to complete your account setup.</p>
        </div>

        {error && (
          <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {done ? (
          <div className="text-center space-y-4">
            <CheckCircle2 className="w-12 h-12 text-emerald-600 mx-auto" />
            <p className="text-sm text-slate-700 font-medium">
              Your administrator account is now active.
            </p>
            <Link
              href="/admin/login"
              className="inline-block w-full py-3 rounded-xl bg-[#102B4E] text-white font-bold text-sm"
            >
              Sign In Now
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1">
              <label className="block text-xs font-semibold text-slate-700">
                Password (min 10 chars, upper, lower, number)
              </label>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-sm"
              />
            </div>
            <div className="space-y-1">
              <label className="block text-xs font-semibold text-slate-700">Confirm Password</label>
              <input
                type="password"
                required
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
                className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-sm"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 rounded-xl bg-[#102B4E] text-white font-bold text-sm flex items-center justify-center gap-2 disabled:opacity-60"
            >
              {loading && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>Set Password & Activate</span>
            </button>
          </form>
        )}
      </div>
    </div>
  );
}

export function SetupAccountPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#102B4E]" />}>
      <SetupAccountInner />
    </Suspense>
  );
}
