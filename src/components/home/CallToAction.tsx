import React from "react";
import Link from "next/link";
import { ArrowRight, Phone, Mail } from "lucide-react";
import { BRAND_DETAILS } from "@/lib/services-data";
import { SparkleIcon } from "@/components/ui/SparkleIcon";

export function CallToAction() {
  return (
    <section className="bg-[#102B4E] text-white py-16 sm:py-24 relative overflow-hidden">
      {/* Subtle brand pattern overlay — extremely faint on dark bg */}
      <div className="absolute inset-0 bg-brand-motif-pattern opacity-[0.02] pointer-events-none" />
      <div className="absolute inset-0 bg-sparkle-pattern-dark opacity-[0.03] pointer-events-none" />

      {/* Subtle radial glow */}
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[550px] h-[550px] bg-[#28ABE3]/8 rounded-full blur-3xl pointer-events-none" />

      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 text-center relative z-10 space-y-6">
        
        {/* Eyebrow */}
        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/10 text-white border border-white/20 text-xs font-bold tracking-wider uppercase backdrop-blur-xs">
          <SparkleIcon size={12} color="#28ABE3" />
          <span>START WITH A COMPLIMENTARY QUOTE</span>
        </div>

        {/* Main Headline */}
        <h2 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight text-white leading-tight">
          Ready for a Cleaner Space?
        </h2>

        {/* Supporting Copy */}
        <p className="text-base sm:text-lg text-blue-100 max-w-2xl mx-auto leading-relaxed font-normal">
          Whether you need help at home, in the workplace, or with a specialist cleaning task, Exclusive Cleaning Solutions is ready to hear from you.
        </p>

        {/* Action Buttons */}
        <div className="flex flex-col sm:flex-row items-center justify-center gap-4 pt-4">
          <Link
            href="/quote"
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-8 py-4 rounded-xl font-bold tracking-wide uppercase text-xs sm:text-sm text-[#102B4E] bg-white hover:bg-slate-100 shadow-xl transition-all duration-200 active:scale-[0.98]"
          >
            <span>GET YOUR FREE QUOTE</span>
            <ArrowRight className="w-4 h-4 text-[#28ABE3]" />
          </Link>

          <Link
            href="/contact"
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-7 py-4 rounded-xl font-bold tracking-wide uppercase text-xs sm:text-sm text-white bg-white/10 hover:bg-white/20 border border-white/20 transition-all duration-200"
          >
            <span>CONTACT OUR TEAM</span>
          </Link>
        </div>

        {/* Direct Contact Bar */}
        <div className="pt-8 border-t border-white/10 flex flex-wrap items-center justify-center gap-6 text-xs text-blue-200">
          <a
            href={`tel:${BRAND_DETAILS.phoneRaw}`}
            className="flex items-center gap-2 hover:text-white transition-colors"
          >
            <Phone className="w-3.5 h-3.5 text-[#28ABE3]" />
            <span>Call us: {BRAND_DETAILS.phone}</span>
          </a>
          <span className="text-blue-400 hidden sm:inline">•</span>
          <a
            href={`mailto:${BRAND_DETAILS.email}`}
            className="flex items-center gap-2 hover:text-white transition-colors"
          >
            <Mail className="w-3.5 h-3.5 text-[#28ABE3]" />
            <span>{BRAND_DETAILS.email}</span>
          </a>
        </div>

      </div>
    </section>
  );
}
