import React from "react";
import Link from "next/link";
import Image from "next/image";
import { ArrowRight, CheckCircle2, ShieldCheck } from "lucide-react";
import { SparkleIcon } from "@/components/ui/SparkleIcon";

export function HeroSection() {
  return (
    <section className="relative overflow-hidden bg-white pt-10 pb-16 sm:pt-14 sm:pb-20 lg:pt-16 lg:pb-24 border-b border-slate-100">
      {/* Brand sparkle pattern overlay — extremely subtle */}
      <div className="absolute inset-0 bg-brand-motif-pattern opacity-[0.025] pointer-events-none" />
      {/* Soft right-side background accent */}
      <div className="absolute top-0 right-0 w-1/2 h-full bg-[#F5F7FA]/70 -z-10 rounded-bl-[80px] hidden lg:block" />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">

          {/* Left Side: Headline & CTAs */}
          <div className="lg:col-span-7 space-y-6 text-left animate-fade-in-rise">

            {/* Small Introductory Label */}
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#EAF1F8] border border-[#28ABE3]/30 text-xs font-bold text-[#102B4E] tracking-wider uppercase">
              <SparkleIcon size={12} color="#28ABE3" />
              <span>EXCLUSIVE CLEANING SOLUTIONS</span>
            </div>

            {/* Main Headline */}
            <h1 className="text-4xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight text-[#171717] leading-[1.12]">
              A Cleaner Space. <br />
              <span className="text-[#102B4E]">A Better Everyday.</span>
            </h1>

            {/* Supporting Text */}
            <p className="text-base sm:text-lg text-slate-600 leading-relaxed max-w-xl">
              From spotless homes to professional workspaces, we deliver reliable cleaning solutions with attention to every detail. Enjoy a fresher environment and more time for what matters most.
            </p>

            {/* Action Buttons */}
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-4 pt-2">
              <Link
                href="/quote"
                className="inline-flex items-center justify-center gap-2 px-7 py-4 rounded-xl font-bold tracking-wide uppercase text-white bg-[#102B4E] hover:bg-[#0B203B] shadow-lg shadow-blue-950/15 transition-all duration-200 active:scale-[0.98] text-sm group"
              >
                <span>GET A FREE QUOTE</span>
                <ArrowRight className="w-4 h-4 text-[#28ABE3] group-hover:translate-x-1 transition-transform" />
              </Link>

              <Link
                href="/services"
                className="inline-flex items-center justify-center gap-2 px-6 py-4 rounded-xl font-bold tracking-wide uppercase text-[#102B4E] bg-[#F5F7FA] hover:bg-[#EAF1F8] border border-slate-200/90 transition-all duration-200 text-sm"
              >
                <span>EXPLORE OUR SERVICES</span>
              </Link>
            </div>

            {/* Supporting Label */}
            <div className="pt-4 border-t border-slate-100 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs sm:text-sm font-semibold text-slate-600">
              <span className="flex items-center gap-1.5 text-slate-800">
                <CheckCircle2 className="w-4 h-4 text-[#28ABE3]" />
                Residential
              </span>
              <span className="text-slate-300">•</span>
              <span className="flex items-center gap-1.5 text-slate-800">
                <CheckCircle2 className="w-4 h-4 text-[#28ABE3]" />
                Commercial
              </span>
              <span className="text-slate-300">•</span>
              <span className="flex items-center gap-1.5 text-slate-800">
                <CheckCircle2 className="w-4 h-4 text-[#28ABE3]" />
                Specialist Cleaning
              </span>
            </div>

          </div>

          {/* Right Side: High-Quality Interior Photograph */}
          <div className="lg:col-span-5 relative">
            <div className="relative mx-auto max-w-lg lg:max-w-none">

              {/* Photo Container */}
              <div className="relative aspect-[4/3] sm:aspect-[5/4] lg:aspect-[4/3.8] rounded-3xl overflow-hidden shadow-xl border border-slate-200/80 bg-slate-100">
                <Image
                  src="https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=1200&q=85"
                  alt="Spotless, beautifully cleaned contemporary living room interior"
                  fill
                  className="object-cover transition-transform duration-700 hover:scale-[1.02]"
                  priority
                  sizes="(max-width: 1024px) 100vw, 45vw"
                />
                {/* Subtle soft gradient base */}
                <div className="absolute inset-0 bg-gradient-to-t from-slate-950/40 via-transparent to-transparent pointer-events-none" />
              </div>

              {/* Floating Information Card */}
              <div className="absolute -bottom-4 -left-4 sm:-bottom-5 sm:-left-5 bg-white/95 backdrop-blur-md rounded-2xl p-4 shadow-xl border border-slate-200/90 flex items-center gap-3.5 max-w-xs animate-float-gentle">
                <div className="w-10 h-10 rounded-xl bg-[#102B4E] text-white flex items-center justify-center shrink-0">
                  <ShieldCheck className="w-5 h-5 text-[#28ABE3]" />
                </div>
                <div>
                  <div className="text-xs font-bold text-[#102B4E] uppercase tracking-wide">
                    Quality-Focused Cleaning
                  </div>
                  <div className="text-[11px] text-slate-600 font-medium">
                    Cleaning Beyond Expectations
                  </div>
                </div>
              </div>

            </div>
          </div>

        </div>
      </div>
    </section>
  );
}
