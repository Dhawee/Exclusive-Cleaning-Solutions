import React from "react";
import Link from "next/link";
import Image from "next/image";
import { ArrowRight, Sparkles, Home, Building2, KeyRound, Hotel, Shirt, Layers, Flame } from "lucide-react";
import { CLEANING_SERVICES } from "@/lib/services-data";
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

export function ServicesOverview() {
  return (
    <section className="py-16 sm:py-24 bg-white relative overflow-hidden" id="services-overview">
      {/* Subtle brand sparkle pattern — barely perceptible */}
      <div className="absolute inset-0 bg-brand-motif-pattern opacity-[0.015] pointer-events-none" />
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
        
        {/* Section Heading */}
        <div className="text-center max-w-3xl mx-auto space-y-3 mb-14">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#EAF1F8] text-xs font-bold tracking-wider uppercase text-[#102B4E]">
            <SparkleIcon size={12} color="#28ABE3" />
            <span>OUR CLEANING CAPABILITIES</span>
          </div>

          <h2 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-[#171717]">
            Cleaning Solutions for Every Space.
          </h2>

          <p className="text-base text-slate-600 leading-relaxed">
            From everyday home cleaning to detailed specialist services, we offer cleaning solutions designed to keep your spaces fresh, comfortable, and presentable.
          </p>
        </div>

        {/* 8 Service Cards Grid: 4 columns on desktop, 2 on tablet, 1 on mobile */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
          {CLEANING_SERVICES.map((service) => {
            const IconComponent = iconMap[service.iconName] || Sparkles;

            return (
              <div
                key={service.id}
                className="group flex flex-col bg-white rounded-2xl border border-slate-200/90 overflow-hidden shadow-xs hover:shadow-xl hover:border-[#28ABE3]/60 transition-all duration-300 transform hover:-translate-y-1.5"
              >
                {/* Card Image Header */}
                <div className="relative h-48 w-full bg-slate-100 overflow-hidden shrink-0">
                  <Image
                    src={service.image}
                    alt={service.title}
                    fill
                    className="object-cover group-hover:scale-105 transition-transform duration-500"
                    sizes="(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 25vw"
                  />
                  
                  {/* Subtle darkening gradient at base */}
                  <div className="absolute inset-0 bg-gradient-to-t from-black/50 via-transparent to-transparent pointer-events-none" />

                  {/* Icon badge */}
                  <div className="absolute bottom-3 right-3 w-9 h-9 rounded-xl bg-white/95 text-[#102B4E] flex items-center justify-center shadow-md">
                    <IconComponent className="w-4 h-4 text-[#28ABE3]" />
                  </div>

                  {/* Category Pill */}
                  {service.badge && (
                    <span className="absolute top-3 left-3 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-white text-[#102B4E] shadow-sm">
                      {service.badge}
                    </span>
                  )}
                </div>

                {/* Card Body */}
                <div className="p-6 flex-1 flex flex-col justify-between space-y-4">
                  <div className="space-y-2">
                    <h3 className="text-lg font-bold text-[#171717] group-hover:text-[#102B4E] transition-colors leading-snug">
                      {service.title}
                    </h3>
                    <p className="text-xs text-slate-600 leading-relaxed line-clamp-3">
                      {service.shortDescription}
                    </p>
                  </div>

                  {/* Card Action Link */}
                  <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
                    <Link
                      href={`/services#${service.slug}`}
                      className="inline-flex items-center gap-1.5 font-bold text-[#102B4E] group-hover:text-[#28ABE3] transition-colors"
                    >
                      <span>Learn More</span>
                      <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-1 transition-transform" />
                    </Link>
                    <Link
                      href={`/quote?service=${service.slug}`}
                      className="text-slate-500 hover:text-[#102B4E] font-medium transition-colors"
                    >
                      Quote →
                    </Link>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Bottom CTA Button */}
        <div className="mt-14 text-center">
          <Link
            href="/services"
            className="inline-flex items-center gap-2 px-8 py-3.5 rounded-xl font-bold tracking-wide uppercase text-xs sm:text-sm text-white bg-[#102B4E] hover:bg-[#0B203B] shadow-md hover:shadow-lg transition-all duration-200"
          >
            <span>EXPLORE ALL SERVICES</span>
            <ArrowRight className="w-4 h-4 text-[#28ABE3]" />
          </Link>
        </div>

      </div>
    </section>
  );
}
