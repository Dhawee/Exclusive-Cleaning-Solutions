import React from "react";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import {
  ArrowRight,
  Target,
  Compass,
  Award,
  ShieldCheck,
  ClockCheck,
  HeartHandshake,
  CheckCircle2,
  MapPin
} from "lucide-react";
import { BRAND_DETAILS } from "@/lib/services-data";
import { SparkleIcon } from "@/components/ui/SparkleIcon";

export const metadata: Metadata = {
  title: "About Us | Exclusive Cleaning Solutions Bristol",
  description:
    "Learn about Exclusive Cleaning Solutions. Committed to delivering exclusive quality, reliability, trust, and peace of mind to Bristol homes and businesses.",
};

export default function AboutPage() {
  const values = [
    {
      num: "01",
      title: "Exclusive Quality",
      quote: 'We don\'t do "good enough." Every clean is completed to a detailed checklist and double-checked. If it\'s not exclusive, it\'s not done.',
      icon: Award
    },
    {
      num: "02",
      title: "Trust & Integrity",
      quote: "We are fully vetted, honest, and respectful. We show up on time, in uniform, and we treat your home, belongings, and privacy with total respect, especially homes with children and pets.",
      icon: ShieldCheck
    },
    {
      num: "03",
      title: "Reliability",
      quote: "When we say we will be there, we will be there. Consistent cleaners, consistent time, consistent results. No last-minute cancellations.",
      icon: ClockCheck
    },
    {
      num: "04",
      title: "Customer First",
      quote: "Clear pricing. No hidden fees. Flexible bookings that work around your life, not ours. Your satisfaction is our final inspection.",
      icon: HeartHandshake
    }
  ];

  return (
    <div className="flex flex-col min-h-screen bg-white">
      
      {/* Page Hero */}
      <section className="bg-gradient-to-b from-[#F0F6FC] via-white to-white py-16 sm:py-24 border-b border-slate-200/80 relative overflow-hidden">
        <div className="absolute inset-0 bg-sparkle-pattern opacity-[0.03] pointer-events-none" />

        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 text-center relative z-10 space-y-4">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white border border-[#28ABE3]/30 shadow-xs text-xs font-semibold text-[#102B4E]">
            <SparkleIcon size={12} color="#28ABE3" />
            <span>OUR HERITAGE & COMMITMENT</span>
          </div>

          <h1 className="text-4xl sm:text-5xl font-extrabold tracking-tight text-slate-900">
            About Exclusive Cleaning Solutions
          </h1>

          <p className="text-lg sm:text-xl text-[#102B4E] font-semibold">
            Cleaning Beyond Expectations.
          </p>
        </div>
      </section>

      {/* Main Narrative Split */}
      <section className="py-16 sm:py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
            
            {/* Left Content */}
            <div className="lg:col-span-7 space-y-6">
              <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#28ABE3]">
                <SparkleIcon size={12} color="#28ABE3" />
                <span>Our Philosophy</span>
              </div>

              <h2 className="text-3xl sm:text-4xl font-bold text-slate-900 leading-tight">
                Dedicated to Delivering Peace of Mind Through Flawless Cleaning.
              </h2>

              <div className="space-y-4 text-base text-slate-600 leading-relaxed">
                <p>
                  Exclusive Cleaning Solutions was founded with a singular conviction: every home, office, and rental space deserves to be treated with meticulous care, professional dignity, and absolute attention to detail.
                </p>
                <p>
                  We believe that a clean environment supports comfort, productivity, and peace of mind. Our aim is to help clients maintain spaces that feel fresh, welcoming, and properly cared for.
                </p>
                <p>
                  Our approach is guided by the belief that exceptional cleaning comes from attention to detail, professional conduct, and a genuine commitment to client satisfaction.
                </p>
              </div>

              <div className="pt-2 flex items-center gap-3 text-xs sm:text-sm text-slate-700 font-medium">
                <MapPin className="w-4 h-4 text-[#28ABE3]" />
                <span>Headquartered at 195 Long Down Avenue, Bristol, BS16 1GE</span>
              </div>
            </div>

            {/* Right Image Feature */}
            <div className="lg:col-span-5 relative">
              <div className="relative aspect-square rounded-3xl overflow-hidden shadow-2xl border-4 border-white bg-slate-100">
                <Image
                  src="https://images.unsplash.com/photo-1581578731548-c64695cc6952?auto=format&fit=crop&w=1000&q=80"
                  alt="Professional cleaner in uniform representing Exclusive Cleaning Solutions"
                  fill
                  className="object-cover"
                  sizes="(max-width: 1024px) 100vw, 40vw"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#0B203B]/75 via-transparent to-transparent pointer-events-none" />

                <div className="absolute bottom-6 left-6 right-6 text-white space-y-1">
                  <div className="text-xs uppercase font-bold text-[#28ABE3]">The Exclusive Standard</div>
                  <div className="text-base font-bold">Uniformed, Vetted, & Dedicated</div>
                  <p className="text-xs text-slate-200">Treating your premises, privacy, and belongings with utmost respect.</p>
                </div>
              </div>
            </div>

          </div>
        </div>
      </section>

      {/* Vision & Mission Cards */}
      <section className="py-16 bg-slate-50 border-y border-slate-200/80">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
            
            {/* Vision Card */}
            <div className="bg-white rounded-3xl p-8 sm:p-10 border border-slate-200/90 shadow-sm space-y-4 relative overflow-hidden">
              <div className="w-12 h-12 rounded-2xl bg-blue-50 text-[#102B4E] flex items-center justify-center">
                <Compass className="w-6 h-6 text-[#28ABE3]" />
              </div>

              <div className="space-y-2">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#28ABE3]">Our Vision</h3>
                <h4 className="text-xl font-bold text-slate-900">Setting the Standard for Excellence</h4>
                <p className="text-slate-600 text-sm sm:text-base leading-relaxed italic">
                  &ldquo;To become a leading and most trusted cleaning service provider, setting the standard for excellence through exceptional quality, reliability, and customer-focused service, while creating cleaner, healthier, and more comfortable spaces for every client.&rdquo;
                </p>
              </div>
            </div>

            {/* Mission Card */}
            <div className="bg-white rounded-3xl p-8 sm:p-10 border border-slate-200/90 shadow-sm space-y-4 relative overflow-hidden">
              <div className="w-12 h-12 rounded-2xl bg-blue-50 text-[#102B4E] flex items-center justify-center">
                <Target className="w-6 h-6 text-[#28ABE3]" />
              </div>

              <div className="space-y-2">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#28ABE3]">Our Mission</h3>
                <h4 className="text-xl font-bold text-slate-900">Making Every Space Spotless and Cared For</h4>
                <p className="text-slate-600 text-sm sm:text-base leading-relaxed italic">
                  &ldquo;To provide reliable, high-quality cleaning that makes every space exclusive, spotless and cared for through professionalism, attention to detail, and an unwavering commitment to customer satisfaction.&rdquo;
                </p>
              </div>
            </div>

          </div>
        </div>
      </section>

      {/* Our 4 Core Values */}
      <section className="py-16 sm:py-24 bg-white" id="values">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          
          <div className="text-center max-w-2xl mx-auto space-y-3 mb-16">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-blue-50 text-xs font-semibold text-[#102B4E]">
              <SparkleIcon size={12} color="#28ABE3" />
              <span>GUIDING PRINCIPLES</span>
            </div>

            <h2 className="text-3xl sm:text-4xl font-bold text-slate-900">
              Our Core Values
            </h2>

            <p className="text-base text-slate-600 leading-relaxed">
              These four pillars define how our team conducts every clean, respects every home, and supports every client.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
            {values.map((v) => {
              const Icon = v.icon;
              return (
                <div
                  key={v.num}
                  className="bg-slate-50/70 rounded-3xl p-8 border border-slate-200/90 hover:border-[#28ABE3] hover:bg-white hover:shadow-lg transition-all duration-300 flex flex-col justify-between space-y-6"
                >
                  <div className="flex items-center justify-between">
                    <div className="w-12 h-12 rounded-xl bg-white text-[#102B4E] shadow-xs border border-slate-200 flex items-center justify-center">
                      <Icon className="w-6 h-6 text-[#28ABE3]" />
                    </div>
                    <span className="text-2xl font-extrabold text-slate-300">
                      {v.num}
                    </span>
                  </div>

                  <div className="space-y-2">
                    <h3 className="text-xl font-bold text-slate-900">
                      {v.title}
                    </h3>
                    <p className="text-sm text-slate-600 leading-relaxed">
                      {v.quote}
                    </p>
                  </div>

                  <div className="pt-2 flex items-center gap-1.5 text-xs font-semibold text-[#102B4E]">
                    <CheckCircle2 className="w-3.5 h-3.5 text-[#28ABE3]" />
                    <span>The Exclusive Standard</span>
                  </div>
                </div>
              );
            })}
          </div>

        </div>
      </section>

      {/* Our Promise Callout */}
      <section className="bg-gradient-to-br from-[#102B4E] to-[#0B203B] text-white py-16 relative overflow-hidden">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 text-center space-y-6 relative z-10">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/10 text-white border border-white/20 text-xs font-semibold">
            <SparkleIcon size={12} color="#28ABE3" />
            <span>OUR PROMISE</span>
          </div>

          <h2 className="text-3xl sm:text-4xl font-extrabold text-white">
            Cleaning Beyond Expectations.
          </h2>

          <p className="text-base sm:text-lg text-blue-100 max-w-2xl mx-auto leading-relaxed">
            Every client interaction reflects our commitment to dependable service, respectful conduct, and quality-focused cleaning.
          </p>

          <div className="pt-4 flex flex-col sm:flex-row items-center justify-center gap-4">
            <Link
              href="/contact"
              className="inline-flex items-center gap-2 px-8 py-3.5 rounded-xl font-bold text-[#102B4E] bg-white hover:bg-blue-50 transition-colors shadow-md text-sm"
            >
              <span>Let&apos;s Talk About Your Cleaning Needs</span>
              <ArrowRight className="w-4 h-4 text-[#28ABE3]" />
            </Link>
          </div>
        </div>
      </section>

    </div>
  );
}
