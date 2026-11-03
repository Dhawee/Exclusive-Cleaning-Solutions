import React from "react";
import { CheckCheck, Clock, HeartHandshake, Building2 } from "lucide-react";

export function TrustStrip() {
  const commitments = [
    {
      title: "QUALITY-FOCUSED CLEANING",
      description: "Attention to detail in every agreed task.",
      icon: CheckCheck
    },
    {
      title: "RELIABLE SERVICE",
      description: "Professional and dependable cleaning arrangements.",
      icon: Clock
    },
    {
      title: "CUSTOMER-FIRST APPROACH",
      description: "Services shaped around client requirements.",
      icon: HeartHandshake
    },
    {
      title: "RESIDENTIAL & COMMERCIAL",
      description: "Solutions for homes, workplaces, and other suitable properties.",
      icon: Building2
    }
  ];

  return (
    <section className="bg-[#F5F7FA] py-10 sm:py-12 border-b border-slate-200/70" aria-label="Core Service Commitments">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {commitments.map((item, index) => {
            const Icon = item.icon;
            return (
              <div
                key={index}
                className="bg-white rounded-2xl p-5 border border-slate-200/90 shadow-xs hover:border-[#28ABE3] hover:shadow-md transition-all duration-300 flex items-start gap-4 group"
              >
                <div className="w-11 h-11 rounded-xl bg-[#EAF1F8] text-[#102B4E] flex items-center justify-center shrink-0 group-hover:bg-[#102B4E] group-hover:text-white transition-colors">
                  <Icon className="w-5 h-5 text-[#28ABE3] group-hover:text-[#28ABE3]" />
                </div>
                <div className="space-y-1">
                  <h3 className="text-xs font-extrabold tracking-wider text-[#171717] group-hover:text-[#102B4E] transition-colors uppercase">
                    {item.title}
                  </h3>
                  <p className="text-xs text-slate-600 leading-relaxed font-normal">
                    {item.description}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
