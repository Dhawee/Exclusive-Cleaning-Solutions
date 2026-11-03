import React from "react";
import Link from "next/link";
import { ArrowRight, ClipboardList, Calculator, CalendarCheck } from "lucide-react";
import { SparkleIcon } from "@/components/ui/SparkleIcon";

export function HowItWorks() {
  const steps = [
    {
      step: "STEP 01",
      title: "TELL US WHAT YOU NEED",
      description: "Choose your preferred service and provide details about your property and cleaning requirements.",
      icon: ClipboardList
    },
    {
      step: "STEP 02",
      title: "RECEIVE YOUR QUOTE",
      description: "We review your requirements and provide a quote or contact you for additional information.",
      icon: Calculator
    },
    {
      step: "STEP 03",
      title: "SCHEDULE YOUR CLEANING",
      description: "Agree on a suitable appointment and prepare to enjoy a cleaner, fresher space.",
      icon: CalendarCheck
    }
  ];

  return (
    <section className="py-16 sm:py-24 bg-white relative" id="how-it-works">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        
        {/* Section Heading */}
        <div className="text-center max-w-2xl mx-auto space-y-3 mb-16">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#EAF1F8] text-xs font-bold tracking-wider uppercase text-[#102B4E]">
            <SparkleIcon size={12} color="#28ABE3" />
            <span>HOW IT WORKS</span>
          </div>

          <h2 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-[#171717]">
            A Better Clean in Three Simple Steps.
          </h2>

          <p className="text-base text-slate-600 leading-relaxed">
            Booking professional cleaning shouldn&apos;t be complicated. Here is how easy it is to get started.
          </p>
        </div>

        {/* 3 Step Cards in a balanced horizontal row on desktop */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
          {steps.map((item, index) => {
            const Icon = item.icon;
            return (
              <div
                key={index}
                className="bg-[#F5F7FA] rounded-2xl p-8 border border-slate-200/80 hover:border-[#28ABE3] hover:bg-white hover:shadow-xl transition-all duration-300 flex flex-col justify-between group"
              >
                <div>
                  <div className="flex items-center justify-between mb-6">
                    <div className="w-12 h-12 rounded-xl bg-white text-[#102B4E] border border-slate-200 flex items-center justify-center shadow-xs group-hover:bg-[#102B4E] group-hover:text-white transition-colors">
                      <Icon className="w-6 h-6 text-[#28ABE3]" />
                    </div>
                    <span className="text-xs font-extrabold tracking-wider text-[#102B4E] bg-white px-3 py-1 rounded-full border border-slate-200/90 shadow-2xs">
                      {item.step}
                    </span>
                  </div>

                  <div className="space-y-2">
                    <h3 className="text-sm font-bold text-[#171717] group-hover:text-[#102B4E] transition-colors uppercase tracking-wide">
                      {item.title}
                    </h3>
                    <p className="text-xs text-slate-600 leading-relaxed font-normal">
                      {item.description}
                    </p>
                  </div>
                </div>

                <div className="mt-8 pt-4 border-t border-slate-200/70 flex items-center text-xs font-bold text-[#102B4E] group-hover:text-[#28ABE3] transition-colors">
                  <span>Part 0{index + 1} of 03</span>
                </div>
              </div>
            );
          })}
        </div>

        {/* CTA Button */}
        <div className="mt-12 text-center">
          <Link
            href="/quote"
            className="inline-flex items-center gap-2 px-8 py-3.5 rounded-xl font-bold tracking-wide uppercase text-xs sm:text-sm text-white bg-[#102B4E] hover:bg-[#0B203B] shadow-md hover:shadow-lg transition-all duration-200"
          >
            <span>GET A FREE QUOTE</span>
            <ArrowRight className="w-4 h-4 text-[#28ABE3]" />
          </Link>
        </div>

      </div>
    </section>
  );
}
