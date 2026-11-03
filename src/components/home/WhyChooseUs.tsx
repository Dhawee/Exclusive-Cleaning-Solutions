import React from "react";
import Image from "next/image";
import { Award, ShieldCheck, ClockCheck, HeartHandshake } from "lucide-react";
import { SparkleIcon } from "@/components/ui/SparkleIcon";

export function WhyChooseUs() {
  const values = [
    {
      title: "EXCLUSIVE QUALITY",
      description: "We focus on the details, following agreed cleaning requirements and aiming for consistent, high-quality results.",
      icon: Award
    },
    {
      title: "TRUST & INTEGRITY",
      description: "We value honesty, respectful conduct, clear communication, and care for the properties entrusted to us.",
      icon: ShieldCheck
    },
    {
      title: "RELIABILITY",
      description: "We understand the importance of dependable scheduling and strive to deliver the service agreed with every client.",
      icon: ClockCheck
    },
    {
      title: "CUSTOMER FIRST",
      description: "Your requirements matter. We aim to provide clear pricing, suitable service arrangements, and responsive communication.",
      icon: HeartHandshake
    }
  ];

  return (
    <section className="py-16 sm:py-24 bg-[#F5F7FA] border-y border-slate-200/70 relative overflow-hidden" id="why-choose-us">
      {/* Subtle brand sparkle pattern — barely perceptible */}
      <div className="absolute inset-0 bg-brand-motif-pattern opacity-[0.015] pointer-events-none" />
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
        
        {/* Section Heading */}
        <div className="max-w-3xl mb-14 space-y-3">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#EAF1F8] text-xs font-bold tracking-wider uppercase text-[#102B4E]">
            <SparkleIcon size={12} color="#28ABE3" />
            <span>THE EXCLUSIVE STANDARD</span>
          </div>

          <h2 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-[#171717]">
            More Than Clean. <br />
            <span className="text-[#102B4E]">A Standard You Can Trust.</span>
          </h2>

          <p className="text-base sm:text-lg text-slate-600 leading-relaxed">
            We believe great cleaning starts with attention to detail and is defined by the experience we provide. Our approach puts quality, reliability, and your peace of mind first.
          </p>
        </div>

        {/* Two-Column Balanced Layout */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
          
          {/* Left Column: 4 Values 2x2 Grid */}
          <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-5">
            {values.map((val, idx) => {
              const Icon = val.icon;
              return (
                <div
                  key={idx}
                  className="bg-white rounded-2xl p-6 border border-slate-200/90 shadow-xs hover:border-[#28ABE3] hover:shadow-md transition-all duration-300 flex flex-col justify-between space-y-3 group"
                >
                  <div className="w-11 h-11 rounded-xl bg-[#EAF1F8] text-[#102B4E] flex items-center justify-center group-hover:bg-[#102B4E] group-hover:text-white transition-colors">
                    <Icon className="w-5 h-5 text-[#28ABE3] group-hover:text-[#28ABE3]" />
                  </div>

                  <div className="space-y-1.5">
                    <h3 className="text-xs font-extrabold tracking-wider text-[#171717] group-hover:text-[#102B4E] transition-colors uppercase">
                      {val.title}
                    </h3>
                    <p className="text-xs text-slate-600 leading-relaxed font-normal">
                      {val.description}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Right Column: High Quality Clean Interior Photo */}
          <div className="lg:col-span-5 relative min-h-[340px] rounded-3xl overflow-hidden shadow-lg border border-slate-200/90 bg-slate-100">
            <Image
              src="https://images.unsplash.com/photo-1556909114-f6e7ad7d3136?auto=format&fit=crop&w=1000&q=85"
              alt="Exclusive Cleaning Solutions professional at work"
              fill
              className="object-cover"
              sizes="(max-width: 1024px) 100vw, 40vw"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#102B4E]/85 via-transparent to-transparent pointer-events-none" />

            <div className="absolute bottom-6 left-6 right-6 text-white space-y-2">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#28ABE3] text-white text-[11px] font-bold uppercase tracking-wider">
                <SparkleIcon size={11} color="#FFFFFF" />
                <span>Our Core Promise</span>
              </span>
              <h4 className="text-xl font-bold">Cleaning Beyond Expectations.</h4>
              <p className="text-xs text-blue-100 leading-relaxed font-normal">
                Every client interaction reflects our commitment to dependable service, respectful conduct, and quality-focused cleaning.
              </p>
            </div>
          </div>

        </div>

      </div>
    </section>
  );
}
