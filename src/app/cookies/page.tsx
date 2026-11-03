import React from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { Cookie, ShieldCheck } from "lucide-react";
import { BRAND_DETAILS } from "@/lib/services-data";
import { SparkleIcon } from "@/components/ui/SparkleIcon";

export const metadata: Metadata = {
  title: "Cookie Policy | Exclusive Cleaning Solutions",
  description:
    "Cookie Policy for Exclusive Cleaning Solutions. How and why we use cookies on our Bristol cleaning services website.",
};

export default function CookiePolicyPage() {
  return (
    <div className="flex flex-col min-h-screen bg-slate-50">
      
      {/* Header */}
      <section className="bg-gradient-to-b from-[#F0F6FC] via-white to-slate-50 py-14 border-b border-slate-200/80">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 text-center space-y-3">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white border border-[#28ABE3]/30 text-xs font-semibold text-[#102B4E]">
            <SparkleIcon size={12} color="#28ABE3" />
            <span>COOKIE TRANSPARENCY</span>
          </div>

          <h1 className="text-3xl sm:text-4xl font-extrabold text-slate-900">
            Cookie Policy
          </h1>

          <p className="text-xs sm:text-sm text-slate-500">
            How we use cookies to provide a reliable, secure user experience.
          </p>
        </div>
      </section>

      {/* Main Content */}
      <main className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-12 flex-1">
        <article className="bg-white rounded-3xl p-8 sm:p-12 border border-slate-200 shadow-sm space-y-8 text-slate-700 text-sm leading-relaxed">
          
          <section className="space-y-3">
            <h2 className="text-xl font-bold text-slate-900 flex items-center gap-2">
              <Cookie className="w-5 h-5 text-[#28ABE3]" />
              1. What Are Cookies?
            </h2>
            <p>
              Cookies are small text files placed on your device (computer, smartphone, or tablet) when you visit our website. They help the website recognise your browser, remember your preferences, and maintain secure session state when filling out quote forms.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="text-xl font-bold text-slate-900">
              2. Cookies We Use
            </h2>
            <div className="space-y-4">
              <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200">
                <h3 className="font-bold text-slate-900 text-sm mb-1">A. Strictly Necessary / Essential Cookies</h3>
                <p className="text-xs text-slate-600">
                  These cookies are vital for the operation of the website, including enabling quote request validation, session continuity, CSRF security, and storing your cookie preferences. Because they are necessary to deliver the requested service, they cannot be disabled.
                </p>
              </div>

              <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200">
                <h3 className="font-bold text-slate-900 text-sm mb-1">B. Performance & Analytical Cookies</h3>
                <p className="text-xs text-slate-600">
                  These cookies collect anonymous aggregated information about how visitors navigate our pages (e.g., pages visited most frequently, average loading times). This helps us optimise page speed and improve local Bristol service delivery.
                </p>
              </div>
            </div>
          </section>

          <section className="space-y-3">
            <h2 className="text-xl font-bold text-slate-900">
              3. Managing Your Cookie Preferences
            </h2>
            <p>
              When you first visit our website, you are presented with our Cookie Consent Banner allowing you to accept all cookies or limit storage to essential cookies only. You can also modify your browser settings at any time to block or delete cookies. Note that disabling essential cookies may impact certain form submission features.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="text-xl font-bold text-slate-900">
              4. Contact Us
            </h2>
            <p>
              If you have any questions regarding our use of cookies, please email{" "}
              <a href={`mailto:${BRAND_DETAILS.email}`} className="text-[#102B4E] underline font-medium">
                {BRAND_DETAILS.email}
              </a>{" "}
              or write to Exclusive Cleaning Solutions, 195 Long Down Avenue, Bristol, BS16 1GE.
            </p>
          </section>

          <div className="pt-6 border-t border-slate-100 flex items-center justify-between">
            <Link
              href="/"
              className="text-xs font-semibold text-[#102B4E] hover:text-[#28ABE3] transition-colors"
            >
              ← Back to Homepage
            </Link>
            <Link
              href="/privacy"
              className="text-xs text-slate-500 hover:text-slate-800 transition-colors"
            >
              View Privacy Policy
            </Link>
          </div>

        </article>
      </main>

    </div>
  );
}
