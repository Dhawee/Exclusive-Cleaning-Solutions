"use client";

import React, { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  ArrowRight,
  Check,
  CheckCircle2,
  Sparkles,
  Home,
  Building2,
  KeyRound,
  Hotel,
  Shirt,
  Layers,
  Flame,
  Filter,
  ShieldCheck,
  HelpCircle
} from "lucide-react";
import { CLEANING_SERVICES, CleaningService } from "@/lib/services-data";
import { SparkleIcon } from "@/components/ui/SparkleIcon";

const iconMap: Record<string, React.ElementType> = {
  Home,
  Building2,
  Sparkles,
  KeyRound,
  Hotel,
  Shirt,
  Layers,
  Flame
};

export default function ServicesPage() {
  const [activeCategory, setActiveCategory] = useState<string>("all");

  const filteredServices = activeCategory === "all"
    ? CLEANING_SERVICES
    : CLEANING_SERVICES.filter((s) => s.category === activeCategory);

  return (
    <div className="flex flex-col min-h-screen bg-slate-50">
      
      {/* Page Hero */}
      <section className="bg-gradient-to-b from-[#F0F6FC] to-slate-50 py-16 sm:py-20 border-b border-slate-200/80 relative overflow-hidden">
        <div className="absolute inset-0 bg-sparkle-pattern opacity-[0.03] pointer-events-none" />

        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 text-center relative z-10 space-y-4">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white border border-[#28ABE3]/30 shadow-xs text-xs font-semibold text-[#102B4E]">
            <SparkleIcon size={12} color="#28ABE3" />
            <span>COMPREHENSIVE CLEANING PORTFOLIO</span>
          </div>

          <h1 className="text-4xl sm:text-5xl font-extrabold tracking-tight text-slate-900">
            Professional Cleaning. <br />
            <span className="text-[#102B4E]">Exceptional Care.</span>
          </h1>

          <p className="text-base sm:text-lg text-slate-600 max-w-2xl mx-auto leading-relaxed">
            Explore our range of cleaning services designed to keep homes, workplaces, and rental properties clean, fresh, and presentable.
          </p>

          <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
            <Link
              href="/quote"
              className="inline-flex items-center gap-2 px-6 py-3 rounded-xl font-semibold text-white bg-[#102B4E] hover:bg-[#0B203B] shadow-md transition-all duration-200 text-sm"
            >
              <span>Request a Quote</span>
              <ArrowRight className="w-4 h-4 text-[#28ABE3]" />
            </Link>
          </div>
        </div>
      </section>

      {/* Category Filter Bar */}
      <section className="sticky top-[73px] z-30 bg-white/95 backdrop-blur-md border-b border-slate-200 py-3 shadow-xs">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between gap-4 overflow-x-auto no-scrollbar py-1">
            <div className="flex items-center gap-1.5 text-xs text-slate-500 font-medium shrink-0">
              <Filter className="w-3.5 h-3.5 text-[#28ABE3]" />
              <span>Filter by Type:</span>
            </div>

            <div className="flex items-center gap-2">
              {[
                { label: "All Services (8)", value: "all" },
                { label: "Domestic", value: "domestic" },
                { label: "Commercial", value: "commercial" },
                { label: "Specialist", value: "specialist" }
              ].map((tab) => (
                <button
                  key={tab.value}
                  type="button"
                  onClick={() => setActiveCategory(tab.value)}
                  className={`px-3.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-all ${
                    activeCategory === tab.value
                      ? "bg-[#102B4E] text-white shadow-xs"
                      : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Services List */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16 flex-1 space-y-16">
        
        {filteredServices.map((service, index) => {
          const IconComponent = iconMap[service.iconName] || Sparkles;
          const isReversed = index % 2 === 1;

          return (
            <section
              key={service.id}
              id={service.slug}
              className="bg-white rounded-3xl border border-slate-200/90 shadow-sm overflow-hidden scroll-mt-28 transition-all duration-300 hover:shadow-md"
            >
              <div className={`grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch ${
                isReversed ? "lg:flex-row-reverse" : ""
              }`}>
                
                {/* Visual Column */}
                <div className={`lg:col-span-5 relative min-h-[300px] sm:min-h-[380px] bg-slate-100 ${
                  isReversed ? "lg:order-2" : "lg:order-1"
                }`}>
                  <Image
                    src={service.image}
                    alt={service.title}
                    fill
                    className="object-cover"
                    sizes="(max-width: 1024px) 100vw, 40vw"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-slate-950/60 via-transparent to-transparent pointer-events-none" />

                  {/* Badge & Category */}
                  <div className="absolute top-4 left-4 flex items-center gap-2">
                    {service.badge && (
                      <span className="px-3 py-1 rounded-full text-xs font-bold bg-white text-[#102B4E] shadow-sm">
                        {service.badge}
                      </span>
                    )}
                    <span className="px-2.5 py-1 rounded-full text-[11px] font-semibold bg-[#102B4E]/90 text-white uppercase tracking-wider backdrop-blur-xs">
                      {service.category}
                    </span>
                  </div>

                  {/* Bristol Availability Tag */}
                  <div className="absolute bottom-4 left-4 right-4 bg-white/95 backdrop-blur-md rounded-xl p-3 border border-white/60 shadow-md flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <div className="w-7 h-7 rounded-lg bg-blue-50 text-[#102B4E] flex items-center justify-center">
                        <IconComponent className="w-4 h-4 text-[#28ABE3]" />
                      </div>
                      <span className="text-xs font-semibold text-slate-800">Available across Bristol</span>
                    </div>
                    <span className="text-[11px] font-medium text-[#28ABE3]">BS16 1GE Hub</span>
                  </div>
                </div>

                {/* Content Column */}
                <div className={`lg:col-span-7 p-6 sm:p-10 flex flex-col justify-between space-y-6 ${
                  isReversed ? "lg:order-1" : "lg:order-2"
                }`}>
                  <div className="space-y-4">
                    <div className="space-y-1">
                      <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#28ABE3]">
                        <SparkleIcon size={12} color="#28ABE3" />
                        <span>{service.headline}</span>
                      </div>
                      <h2 className="text-2xl sm:text-3xl font-bold text-slate-900">
                        {service.title}
                      </h2>
                    </div>

                    <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
                      {service.fullDescription}
                    </p>

                    {/* What's Included / Key Tasks Checklist */}
                    <div className="pt-2 space-y-2.5">
                      <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                        <CheckCircle2 className="w-3.5 h-3.5 text-[#28ABE3]" />
                        <span>Key Tasks & Inclusions</span>
                      </h3>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-slate-600">
                        {service.includedTasks.map((task, idx) => (
                          <div key={idx} className="flex items-start gap-2">
                            <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                            <span>{task}</span>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Ideal For */}
                    <div className="pt-2 space-y-1.5 bg-slate-50 p-3.5 rounded-xl border border-slate-200/80 text-xs">
                      <span className="font-semibold text-slate-800 block">Ideal For:</span>
                      <ul className="list-disc list-inside space-y-0.5 text-slate-600">
                        {service.idealFor.map((item, idx) => (
                          <li key={idx}>{item}</li>
                        ))}
                      </ul>
                    </div>

                    {/* Pricing / Scope Transparency */}
                    <div className="text-[11px] text-slate-500 italic flex items-center gap-1.5">
                      <HelpCircle className="w-3.5 h-3.5 text-[#28ABE3] shrink-0" />
                      <span>{service.pricingNote} Precise scope agreed prior to booking.</span>
                    </div>
                  </div>

                  {/* Actions */}
                  <div className="pt-4 border-t border-slate-100 flex flex-col sm:flex-row items-center gap-3">
                    <Link
                      href={`/quote?service=${service.slug}`}
                      className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl font-semibold text-white bg-[#102B4E] hover:bg-[#0B203B] shadow-sm hover:shadow transition-all text-xs sm:text-sm"
                    >
                      <span>Request a Quote for {service.title}</span>
                      <ArrowRight className="w-4 h-4 text-[#28ABE3]" />
                    </Link>

                    <Link
                      href="/contact"
                      className="w-full sm:w-auto inline-flex items-center justify-center px-4 py-3 rounded-xl font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 transition-colors text-xs sm:text-sm"
                    >
                      <span>Ask a Question</span>
                    </Link>
                  </div>
                </div>

              </div>
            </section>
          );
        })}

        {/* Custom Scope / Questions Banner */}
        <div className="bg-gradient-to-r from-blue-50 to-slate-100 rounded-3xl p-8 border border-blue-200 flex flex-col sm:flex-row items-center justify-between gap-6">
          <div className="space-y-2 text-left">
            <h3 className="text-xl font-bold text-slate-900">
              Need a Combined Package or Bespoke Arrangement?
            </h3>
            <p className="text-xs sm:text-sm text-slate-600 max-w-xl">
              We frequently bundle services (e.g. End of Tenancy + Oven + Carpet cleaning) or arrange commercial multi-site schedules. Contact our Bristol team for tailored arrangements.
            </p>
          </div>
          <Link
            href="/quote?service=multiple-services"
            className="shrink-0 px-6 py-3 rounded-xl font-semibold text-white bg-[#102B4E] hover:bg-[#0B203B] text-xs sm:text-sm shadow-md"
          >
            Request Multiple Services
          </Link>
        </div>

      </main>

    </div>
  );
}
