"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { Cookie, Shield, Check } from "lucide-react";

export function CookieBanner() {
  const [hasConsented, setHasConsented] = useState<boolean | null>(null);

  useEffect(() => {
    const consent = localStorage.getItem("ecs_cookie_consent");
    if (!consent) {
      setHasConsented(false);
    } else {
      setHasConsented(true);
    }
  }, []);

  const handleAcceptAll = () => {
    localStorage.setItem("ecs_cookie_consent", "all");
    setHasConsented(true);
  };

  const handleAcceptEssential = () => {
    localStorage.setItem("ecs_cookie_consent", "essential");
    setHasConsented(true);
  };

  if (hasConsented !== false) {
    return null;
  }

  return (
    <div
      role="region"
      aria-label="Cookie consent banner"
      className="fixed bottom-4 left-4 right-4 md:left-auto md:right-6 md:max-w-md z-50 bg-white/95 backdrop-blur-md rounded-2xl p-5 shadow-2xl border border-slate-200/80 text-slate-800 animate-fade-in-rise"
    >
      <div className="flex items-start gap-3">
        <div className="w-9 h-9 rounded-xl bg-blue-50 text-[#102B4E] flex items-center justify-center shrink-0 mt-0.5 border border-blue-100">
          <Cookie className="w-5 h-5 text-[#28ABE3]" />
        </div>
        <div className="space-y-2 text-xs">
          <h4 className="font-semibold text-sm text-[#102B4E] flex items-center gap-1.5">
            Privacy & Cookies
          </h4>
          <p className="text-slate-600 leading-relaxed">
            We use essential cookies to make our quote and booking enquiry system work properly. With your permission, we also use analytical cookies to improve our services in Bristol.
          </p>
          <div className="flex items-center gap-2 pt-1 text-[11px] text-slate-500">
            <Shield className="w-3.5 h-3.5 text-[#28ABE3]" />
            <span>UK GDPR Compliant</span>
            <span>•</span>
            <Link href="/privacy" className="text-[#102B4E] underline hover:text-[#28ABE3]">
              Read Policy
            </Link>
          </div>
        </div>
      </div>

      <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-end gap-2.5">
        <button
          type="button"
          onClick={handleAcceptEssential}
          className="px-3 py-1.5 rounded-lg text-xs font-medium text-slate-700 hover:bg-slate-100 transition-colors"
        >
          Essential Only
        </button>
        <button
          type="button"
          onClick={handleAcceptAll}
          className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg text-xs font-semibold text-white bg-[#102B4E] hover:bg-[#0B203B] shadow-sm transition-all"
        >
          <Check className="w-3.5 h-3.5 text-[#28ABE3]" />
          <span>Accept All</span>
        </button>
      </div>
    </div>
  );
}
