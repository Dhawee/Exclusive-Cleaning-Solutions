"use client";

import React, { useState } from "react";
import Link from "next/link";
import { KeyRound, Mail, CheckCircle2, AlertCircle, Loader2, ArrowLeft } from "lucide-react";
import { adminFetch } from "../utils/api";
import "../styles/admin.css";

export function ForgotPasswordPage() {
  const [step, setStep] = useState<"request" | "verify" | "done">("request");
  const [email, setEmail] = useState("");
  const [otp, setOtp] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const handleRequestOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setMessage("");
    setLoading(true);
    try {
      const res = await adminFetch<{ message: string }>("/api/admin/auth/forgot-password/request-otp", {
        method: "POST",
        body: JSON.stringify({ email }),
      });
      setMessage(res.message);
      setStep("verify");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to send OTP.");
    } finally {
      setLoading(false);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (newPassword !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }
    setLoading(true);
    try {
      await adminFetch("/api/admin/auth/forgot-password/verify-otp", {
        method: "POST",
        body: JSON.stringify({ email, otp }),
      });
      const res = await adminFetch<{ message: string }>("/api/admin/auth/forgot-password/reset-password", {
        method: "POST",
        body: JSON.stringify({ email, otp, newPassword }),
      });
      setMessage(res.message);
      setStep("done");
    } catch (err) {
      setError(err instanceof Error ? err.message : "OTP verification or password reset failed.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="ecs-admin-root min-h-screen flex items-center justify-center p-4 bg-gradient-to-br from-[#0B1F3A] via-[#102B4E] to-[#0A1C36]">
      <div className="w-full max-w-md bg-white rounded-3xl shadow-2xl border border-slate-200 p-8 space-y-6">
        <div className="text-center space-y-2">
          <div className="w-12 h-12 rounded-2xl bg-[#EAF1F8] text-[#102B4E] flex items-center justify-center mx-auto">
            <KeyRound className="w-6 h-6 text-[#28ABE3]" />
          </div>
          <h1 className="text-xl font-extrabold text-slate-900">OTP Password Recovery</h1>
          <p className="text-xs text-slate-500">
            Reset your administrator password with a one-time verification code sent to your email address.
          </p>
        </div>

        {error && (
          <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {message && step !== "done" && (
          <div className="p-3 rounded-xl bg-blue-50 border border-blue-200 text-blue-800 text-xs">
            {message}
          </div>
        )}

        {step === "request" && (
          <form onSubmit={handleRequestOtp} className="space-y-4">
            <div className="space-y-1">
              <label className="block text-xs font-semibold text-slate-700">Registered Administrator Email</label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="example@gmail.com"
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:border-[#102B4E]"
                />
              </div>
            </div>
            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 rounded-xl bg-[#102B4E] hover:bg-[#0B203B] text-white font-bold text-sm flex items-center justify-center gap-2 disabled:opacity-60"
            >
              {loading && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>Send 6-Digit OTP</span>
            </button>
          </form>
        )}

        {step === "verify" && (
          <form onSubmit={handleResetPassword} className="space-y-4">
            <div className="space-y-1">
              <label className="block text-xs font-semibold text-slate-700">6-Digit OTP Code</label>
              <input
                type="text"
                required
                maxLength={6}
                pattern="\d{6}"
                value={otp}
                onChange={(e) => setOtp(e.target.value.replace(/\D/g, ""))}
                placeholder="123456"
                className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-center font-mono text-lg tracking-widest focus:outline-none focus:border-[#102B4E]"
              />
            </div>
            <div className="space-y-1">
              <label className="block text-xs font-semibold text-slate-700">
                New Password (min 10 chars, upper, lower, number)
              </label>
              <input
                type="password"
                required
                placeholder="Enter your password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:border-[#102B4E]"
              />
            </div>
            <div className="space-y-1">
              <label className="block text-xs font-semibold text-slate-700">Confirm New Password</label>
              <input
                type="password"
                required
                placeholder="Enter your password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:border-[#102B4E]"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 rounded-xl bg-[#102B4E] hover:bg-[#0B203B] text-white font-bold text-sm flex items-center justify-center gap-2 disabled:opacity-60"
            >
              {loading && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>Verify OTP & Update Password</span>
            </button>
          </form>
        )}

        {step === "done" && (
          <div className="text-center space-y-4">
            <CheckCircle2 className="w-12 h-12 text-emerald-600 mx-auto" />
            <p className="text-sm text-slate-700 font-medium">{message}</p>
            <Link
              href="/admin/login"
              className="inline-block w-full py-3 rounded-xl bg-[#102B4E] text-white font-bold text-sm"
            >
              Proceed to Login
            </Link>
          </div>
        )}

        <div className="pt-2 text-center">
          <Link href="/admin/login" className="inline-flex items-center gap-1.5 text-xs text-slate-500 hover:text-[#102B4E]">
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Administrator Login</span>
          </Link>
        </div>
      </div>
    </div>
  );
}
