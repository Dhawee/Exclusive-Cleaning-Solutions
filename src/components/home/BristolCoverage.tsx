import React from "react";
import Link from "next/link";
import { MapPin, Check, ArrowRight } from "lucide-react";
import { BRAND_DETAILS } from "@/lib/services-data";
import { SparkleIcon } from "@/components/ui/SparkleIcon";

export function BristolCoverage() {
  return (
    <section className="py-16 sm:py-20 bg-white border-t border-slate-200/70" id="bristol-coverage">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          
          <div className="lg:col-span-7 space-y-4">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#EAF1F8] text-xs font-bold tracking-wider uppercase text-[#102B4E]">
              <SparkleIcon size={12} color="#28ABE3" />
              <span>LOCAL SERVICE AREA</span>
            </div>

            <h2 className="text-3xl font-extrabold tracking-tight text-[#171717]">
              Proudly Serving Bristol & Surrounding Neighbourhoods
            </h2>

            <p className="text-base text-slate-600 leading-relaxed font-normal">
              Based at <strong className="text-[#171717] font-semibold">{BRAND_DETAILS.address}</strong>, our reliable cleaning teams service homes, apartments, commercial offices, and short-term rentals throughout the greater Bristol metropolitan area.
            </p>

            {/* Postcode list */}
            <div className="pt-2 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {BRAND_DETAILS.serviceAreas.map((area, idx) => (
                <div key={idx} className="flex items-center gap-2 text-xs sm:text-sm text-slate-700 font-medium">
                  <div className="w-4 h-4 rounded-full bg-[#EAF1F8] text-[#102B4E] flex items-center justify-center shrink-0">
                    <Check className="w-2.5 h-2.5 text-[#28ABE3]" />
                  </div>
                  <span>{area}</span>
                </div>
              ))}
            </div>

            <div className="pt-4 flex items-center gap-4">
              <Link
                href="/contact"
                className="inline-flex items-center gap-1.5 text-xs font-bold text-[#102B4E] hover:text-[#28ABE3] transition-colors"
              >
                <span>Check your specific postcode</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>

          <div className="lg:col-span-5 bg-[#F5F7FA] rounded-3xl p-6 sm:p-8 border border-slate-200/90 space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#102B4E] text-white flex items-center justify-center shrink-0">
                <MapPin className="w-5 h-5 text-[#28ABE3]" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-[#171717]">Bristol Headquarters</h3>
                <p className="text-xs text-slate-600 font-normal">195 Long Down Avenue, Bristol, BS16 1GE</p>
              </div>
            </div>

            <div className="text-xs text-slate-600 space-y-2 bg-white p-4 rounded-2xl border border-slate-200/80 font-normal">
              <p>
                <strong>Need cleaning outside central Bristol?</strong> We regularly accommodate regular commercial and end-of-tenancy requests across Bath, South Gloucestershire, and North Somerset upon prior arrangement.
              </p>
            </div>

            <Link
              href="/quote"
              className="w-full flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-[#102B4E] text-white font-bold text-xs uppercase tracking-wide hover:bg-[#0B203B] transition-colors shadow-sm"
            >
              <span>GET A BRISTOL CLEANING QUOTE</span>
              <ArrowRight className="w-3.5 h-3.5 text-[#28ABE3]" />
            </Link>
          </div>

        </div>
      </div>
    </section>
  );
}
