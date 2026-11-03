import React from "react";
import { Sparkles, CalendarCheck2, CheckCircle } from "lucide-react";
import { SparkleIcon } from "@/components/ui/SparkleIcon";

export function FeaturedBenefits() {
  const benefits = [
    {
      title: "A Fresher Environment",
      description: "Enjoy spaces that feel cleaner, more comfortable, and more welcoming for your family, visitors, or clients.",
      icon: Sparkles
    },
    {
      title: "Convenience That Fits Your Needs",
      description: "Explore flexible cleaning arrangements suited specifically to your property layout, lifestyle, and agreed requirements.",
      icon: CalendarCheck2
    },
    {
      title: "Professional Attention to Detail",
      description: "Experience a service approach focused on quality, care, and consistent standards backed by a systematic checklist.",
      icon: CheckCircle
    }
  ];

  return (
    <section className="py-16 sm:py-24 bg-[#F5F7FA] border-t border-slate-200/70 relative">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        
        {/* Section Heading */}
        <div className="text-center max-w-2xl mx-auto space-y-3 mb-14">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#EAF1F8] text-xs font-bold tracking-wider uppercase text-[#102B4E]">
            <SparkleIcon size={12} color="#28ABE3" />
            <span>CLIENT OUTCOMES</span>
          </div>

          <h2 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-[#171717]">
            More Time for What Matters.
          </h2>

          <p className="text-base text-slate-600 leading-relaxed font-normal">
            Let us take care of the cleaning while you focus on your home, business, family, and everyday priorities.
          </p>
        </div>

        {/* 3 Benefit Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
          {benefits.map((item, idx) => {
            const Icon = item.icon;
            return (
              <div
                key={idx}
                className="bg-white rounded-2xl p-8 border border-slate-200/90 shadow-xs hover:shadow-md hover:border-[#28ABE3]/60 transition-all duration-300 space-y-4"
              >
                <div className="w-12 h-12 rounded-xl bg-[#EAF1F8] text-[#102B4E] flex items-center justify-center">
                  <Icon className="w-6 h-6 text-[#28ABE3]" />
                </div>
                
                <h3 className="text-lg font-bold text-[#171717]">
                  {item.title}
                </h3>
                
                <p className="text-sm text-slate-600 leading-relaxed font-normal">
                  {item.description}
                </p>
              </div>
            );
          })}
        </div>

      </div>
    </section>
  );
}
