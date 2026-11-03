import React from "react";
import Link from "next/link";
import { ShieldCheck, CheckCircle2, MessageSquareQuote } from "lucide-react";
import { SparkleIcon } from "@/components/ui/SparkleIcon";

export function Testimonials() {
  return (
    <section className="py-16 sm:py-24 bg-[#F5F7FA] border-t border-slate-200/70 relative" id="client-satisfaction">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        
        {/* Section Header */}
        <div className="text-center max-w-2xl mx-auto space-y-3 mb-14">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#EAF1F8] text-xs font-bold tracking-wider uppercase text-[#102B4E]">
            <SparkleIcon size={12} color="#28ABE3" />
            <span>CLIENT COMMITMENT & FEEDBACK</span>
          </div>

          <h2 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-[#171717]">
            Trusted to Make Every Space Shine.
          </h2>

          <p className="text-base text-slate-600 leading-relaxed font-normal">
            We believe the best measure of our service is the experience of the people we serve.
          </p>
        </div>

        {/* Exclusive Satisfaction Guarantee Card & Service Standards */}
        <div className="max-w-4xl mx-auto bg-white rounded-3xl p-8 sm:p-12 border border-slate-200/90 shadow-lg relative overflow-hidden">
          <div className="relative z-10 grid grid-cols-1 md:grid-cols-12 gap-8 items-center">
            
            <div className="md:col-span-8 space-y-5">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-50 text-emerald-800 text-xs font-bold border border-emerald-200">
                <ShieldCheck className="w-4 h-4 text-emerald-600" />
                <span>Our 100% Satisfaction Guarantee</span>
              </div>

              <h3 className="text-2xl font-bold text-[#171717] leading-snug">
                Your Satisfaction Is Our Final Inspection.
              </h3>

              <p className="text-sm text-slate-600 leading-relaxed font-normal">
                We believe in genuine accountability. If any agreed task on our checklist does not meet our high standards, simply notify our Bristol team within 24 hours and we will return to re-clean that specific area promptly at no extra charge.
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs text-slate-700 pt-2 font-medium">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-[#28ABE3]" />
                  <span>No unverified claims or fake reviews</span>
                </div>
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-[#28ABE3]" />
                  <span>Transparent communication</span>
                </div>
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-[#28ABE3]" />
                  <span>Full public liability insurance</span>
                </div>
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-[#28ABE3]" />
                  <span>Consistent, dedicated cleaners</span>
                </div>
              </div>
            </div>

            {/* Right Card Callout */}
            <div className="md:col-span-4 bg-[#F5F7FA] rounded-2xl p-6 border border-slate-200/90 flex flex-col justify-between space-y-4 text-center">
              <div className="w-12 h-12 mx-auto rounded-xl bg-white text-[#102B4E] flex items-center justify-center shadow-xs">
                <MessageSquareQuote className="w-6 h-6 text-[#28ABE3]" />
              </div>

              <div className="space-y-1">
                <h4 className="text-sm font-bold text-[#171717]">Are You a Client?</h4>
                <p className="text-xs text-slate-500 leading-relaxed font-normal">
                  We welcome your honest feedback. Help us continually improve our Bristol cleaning services.
                </p>
              </div>

              <Link
                href="/contact?subject=Client+Feedback"
                className="w-full py-2.5 px-3 rounded-xl bg-[#102B4E] text-white text-xs font-bold hover:bg-[#0B203B] transition-colors"
              >
                Share Feedback
              </Link>
            </div>

          </div>
        </div>

      </div>
    </section>
  );
}
