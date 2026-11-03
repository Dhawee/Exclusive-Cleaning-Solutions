import React, { Suspense } from "react";
import type { Metadata } from "next";
import { QuoteForm } from "@/components/quote/QuoteForm";
import { QuoteEstimator } from "@/components/quote/QuoteEstimator";
import { SparkleIcon } from "@/components/ui/SparkleIcon";
import { ShieldCheck, Phone, CheckCircle2 } from "lucide-react";
import { BRAND_DETAILS } from "@/lib/services-data";

export const metadata: Metadata = {
  title: "Request a Free Quote | Exclusive Cleaning Solutions Bristol",
  description:
    "Get a transparent, customized cleaning quote for your Bristol home, workplace, tenancy, or short-term rental. Fast response, no hidden fees.",
};

export default function QuotePage() {
  return (
    <div className="flex flex-col min-h-screen bg-slate-50">
      
      {/* Page Header */}
      <section className="bg-gradient-to-b from-[#F0F6FC] via-white to-slate-50 py-14 sm:py-18 border-b border-slate-200/80 relative overflow-hidden">
        <div className="absolute inset-0 bg-sparkle-pattern opacity-[0.03] pointer-events-none" />

        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 text-center relative z-10 space-y-4">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white border border-[#28ABE3]/30 shadow-xs text-xs font-semibold text-[#102B4E]">
            <SparkleIcon size={12} color="#28ABE3" />
            <span>NO OBLIGATION QUOTATION</span>
          </div>

          <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight text-slate-900 leading-tight">
            Let&apos;s Find the Right Cleaning Solution for You.
          </h1>

          <p className="text-base sm:text-lg text-slate-600 max-w-2xl mx-auto leading-relaxed">
            Tell us a little about your cleaning requirements, and our Bristol team will review your enquiry and get in touch with a bespoke proposal.
          </p>

          <div className="flex flex-wrap items-center justify-center gap-6 pt-2 text-xs text-slate-600 font-medium">
            <span className="flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 text-[#28ABE3]" />
              <span>Transparent Pricing</span>
            </span>
            <span className="flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 text-[#28ABE3]" />
              <span>No Hidden Surcharges</span>
            </span>
            <span className="flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 text-[#28ABE3]" />
              <span>Prompt Bristol Response</span>
            </span>
          </div>
        </div>
      </section>

      {/* Main Quote Content Grid */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16 flex-1">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
          
          {/* Left Column: The Form */}
          <div className="lg:col-span-8">
            <Suspense fallback={
              <div className="bg-white rounded-3xl p-12 text-center text-slate-400 border border-slate-200">
                Loading quote form...
              </div>
            }>
              <QuoteForm />
            </Suspense>
          </div>

          {/* Right Column: Estimator & Direct Contact Box */}
          <div className="lg:col-span-4 space-y-6">
            
            {/* Interactive ballpark calculator */}
            <QuoteEstimator />

            {/* Need Direct Assistance Box */}
            <div className="bg-white rounded-3xl p-6 border border-slate-200/90 shadow-sm space-y-4">
              <div className="w-10 h-10 rounded-xl bg-blue-50 text-[#102B4E] flex items-center justify-center">
                <Phone className="w-5 h-5 text-[#28ABE3]" />
              </div>

              <div className="space-y-1">
                <h3 className="text-base font-bold text-slate-900">Prefer to Speak to Us?</h3>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Have an urgent requirement or complex commercial site in Bristol? Give our friendly team a call or message us on WhatsApp.
                </p>
              </div>

              <div className="pt-1">
                <a
                  href={`tel:${BRAND_DETAILS.phoneRaw}`}
                  className="w-full flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-[#102B4E] text-white font-semibold text-xs hover:bg-[#0B203B] transition-colors"
                >
                  <Phone className="w-3.5 h-3.5 text-[#28ABE3]" />
                  <span>Call {BRAND_DETAILS.phone}</span>
                </a>
              </div>

              <div className="pt-2 border-t border-slate-100 flex items-center gap-2 text-[11px] text-slate-500">
                <ShieldCheck className="w-4 h-4 text-[#28ABE3] shrink-0" />
                <span>Mon - Fri: 08:00 - 18:30 • Sat: 09:00 - 16:00</span>
              </div>
            </div>

          </div>

        </div>
      </main>

    </div>
  );
}
