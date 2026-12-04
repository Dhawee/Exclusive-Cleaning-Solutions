"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Lock, Mail, AlertCircle, Loader2, ShieldCheck, ArrowRight } from "lucide-react";
import { useAdminAuth } from "../utils/auth";
import "../styles/admin.css";

export function LoginPage() {
  const { admin, loading, login } = useAdminAuth();
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [remember, setRemember] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [sessionNotice, setSessionNotice] = useState("");

  useEffect(() => {
    if (typeof window !== "undefined") {
      const storedNotice = window.sessionStorage.getItem("ecs_admin_session_notice");
      if (storedNotice) {
        setSessionNotice(storedNotice);
        window.sessionStorage.removeItem("ecs_admin_session_notice");
      } else if (window.location.search.includes("reason=expired")) {
        setSessionNotice("Your administrator session expired. Please sign in again.");
      }
    }
  }, []);

  useEffect(() => {
    if (!loading && admin) {
      router.replace("/admin/dashboard");
    }
  }, [loading, admin, router]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      await login(email, password, remember);
      router.replace("/admin/dashboard");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sign in failed. Please check your credentials.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="ecs-admin-root min-h-screen flex items-center justify-center p-4 bg-gradient-to-br from-[#0B1F3A] via-[#102B4E] to-[#0A1C36]">
      <div className="w-full max-w-md bg-white rounded-3xl shadow-2xl border border-slate-200 p-8 space-y-6">
        <div className="text-center space-y-2">
          <div className="w-12 h-12 rounded-2xl bg-[#102B4E] text-white flex items-center justify-center mx-auto shadow-md">
            <ShieldCheck className="w-6 h-6 text-[#28ABE3]" />
          </div>
          <div className="text-[11px] font-bold uppercase tracking-widest text-[#28ABE3]">
            Exclusive Cleaning Solutions
          </div>
          <h1 className="text-2xl font-extrabold text-slate-900">Administrator Portal</h1>
          <p className="text-xs text-slate-500">
            Authorized personnel only. Sign in to manage enquiries, bookings, and communications.
          </p>
        </div>

        {sessionNotice && !error && (
          <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
            <span>{sessionNotice}</span>
          </div>
        )}

        {error && (
          <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1">
            <label htmlFor="admin-email" className="block text-xs font-semibold text-slate-700">
              Administrator Email
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
              <input
                id="admin-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="example@gmail.com"
                className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:border-[#102B4E] focus:ring-2 focus:ring-blue-100"
              />
            </div>
          </div>

          <div className="space-y-1">
            <div className="flex items-center justify-between">
              <label htmlFor="admin-password" className="block text-xs font-semibold text-slate-700">
                Password
              </label>
              <Link
                href="/admin/forgot-password"
                className="text-xs font-semibold text-[#102B4E] hover:text-[#28ABE3]"
              >
                Forgot Password?
              </Link>
            </div>
            <div className="relative">
              <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
              <input
                id="admin-password"
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
                className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:border-[#102B4E] focus:ring-2 focus:ring-blue-100"
              />
            </div>
          </div>

          <label className="flex items-center gap-2 text-xs text-slate-600">
            <input
              type="checkbox"
              checked={remember}
              onChange={(e) => setRemember(e.target.checked)}
              className="rounded border-slate-300"
            />
            <span>Keep me signed in on this trusted device</span>
          </label>

          <button
            type="submit"
            disabled={submitting}
            className="w-full flex items-center justify-center gap-2 py-3 rounded-xl bg-[#102B4E] hover:bg-[#0B203B] text-white font-bold text-sm shadow-md transition-all disabled:opacity-60"
          >
            {submitting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin text-[#28ABE3]" />
                <span>Verifying...</span>
              </>
            ) : (
              <>
                <span>Sign In to Admin Dashboard</span>
                <ArrowRight className="w-4 h-4 text-[#28ABE3]" />
              </>
            )}
          </button>
        </form>

        <div className="pt-3 border-t border-slate-100 text-center">
          <Link href="/" className="text-xs text-slate-500 hover:text-[#102B4E]">
            ← Return to Customer Website
          </Link>
        </div>
      </div>
    </div>
  );
}
