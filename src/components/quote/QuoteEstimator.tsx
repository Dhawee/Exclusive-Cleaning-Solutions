"use client";

import React, { useState } from "react";
import { Calculator, Sparkles, Check, Info } from "lucide-react";
import { SparkleIcon } from "@/components/ui/SparkleIcon";

export function QuoteEstimator() {
  const [bedrooms, setBedrooms] = useState<number>(2);
  const [bathrooms, setBathrooms] = useState<number>(1);
  const [serviceType, setServiceType] = useState<string>("residential");
  const [frequency, setFrequency] = useState<string>("weekly");

  // Approximate ballpark hourly / rate estimate for Bristol local benchmark
  const calculateEstimate = () => {
    let baseHours = 2.0;

    // Room factors
    baseHours += (bedrooms - 1) * 0.75;
    baseHours += (bathrooms - 1) * 0.5;

    let multiplier = 1.0;
    if (serviceType === "deep") multiplier = 1.6;
    if (serviceType === "end-of-tenancy") multiplier = 1.8;

    const totalHours = Math.max(2, Math.round(baseHours * multiplier * 2) / 2);
    
    // Bristol average quality cleaning estimate guideline
    const hourlyRate = frequency === "weekly" ? 18.5 : frequency === "fortnightly" ? 19.5 : 22.0;
    const estimatedCost = Math.round(totalHours * hourlyRate);

    return {
      hours: totalHours,
      estimatedCost
    };
  };

  const { hours, estimatedCost } = calculateEstimate();

  return (
    <div className="bg-gradient-to-br from-blue-50/60 to-slate-50 rounded-3xl p-6 sm:p-8 border border-blue-200/80 shadow-md space-y-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-[#102B4E] text-white flex items-center justify-center">
            <Calculator className="w-5 h-5 text-[#28ABE3]" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-slate-900">Interactive Ballpark Estimator</h3>
            <p className="text-[11px] text-slate-500">Quick Bristol benchmark calculation</p>
          </div>
        </div>
        <span className="text-[10px] uppercase font-bold text-[#28ABE3] bg-white px-2.5 py-1 rounded-full border border-blue-100">
          Guide Only
        </span>
      </div>

      <div className="space-y-4 text-xs">
        {/* Bedrooms selector */}
        <div>
          <div className="flex justify-between font-semibold text-slate-700 mb-1.5">
            <span>Number of Bedrooms:</span>
            <span className="font-bold text-[#102B4E]">{bedrooms} {bedrooms === 1 ? "Bed" : "Beds"}</span>
          </div>
          <div className="flex gap-2">
            {[1, 2, 3, 4, 5].map((num) => (
              <button
                key={num}
                type="button"
                onClick={() => setBedrooms(num)}
                className={`flex-1 py-1.5 rounded-lg border font-medium transition-all ${
                  bedrooms === num
                    ? "bg-[#102B4E] text-white border-[#102B4E]"
                    : "bg-white text-slate-700 border-slate-200 hover:bg-slate-100"
                }`}
              >
                {num}
              </button>
            ))}
          </div>
        </div>

        {/* Bathrooms selector */}
        <div>
          <div className="flex justify-between font-semibold text-slate-700 mb-1.5">
            <span>Number of Bathrooms:</span>
            <span className="font-bold text-[#102B4E]">{bathrooms} {bathrooms === 1 ? "Bath" : "Baths"}</span>
          </div>
          <div className="flex gap-2">
            {[1, 2, 3, 4].map((num) => (
              <button
                key={num}
                type="button"
                onClick={() => setBathrooms(num)}
                className={`flex-1 py-1.5 rounded-lg border font-medium transition-all ${
                  bathrooms === num
                    ? "bg-[#102B4E] text-white border-[#102B4E]"
                    : "bg-white text-slate-700 border-slate-200 hover:bg-slate-100"
                }`}
              >
                {num}
              </button>
            ))}
          </div>
        </div>

        {/* Service Type */}
        <div>
          <span className="font-semibold text-slate-700 block mb-1.5">Cleaning Standard:</span>
          <div className="grid grid-cols-3 gap-2">
            {[
              { label: "Regular", val: "residential" },
              { label: "Deep Clean", val: "deep" },
              { label: "End of Tenancy", val: "end-of-tenancy" }
            ].map((s) => (
              <button
                key={s.val}
                type="button"
                onClick={() => setServiceType(s.val)}
                className={`py-1.5 px-2 rounded-lg border text-center font-medium transition-all ${
                  serviceType === s.val
                    ? "bg-[#102B4E] text-white border-[#102B4E]"
                    : "bg-white text-slate-700 border-slate-200 hover:bg-slate-100"
                }`}
              >
                {s.label}
              </button>
            ))}
          </div>
        </div>

        {/* Frequency */}
        <div>
          <span className="font-semibold text-slate-700 block mb-1.5">Frequency:</span>
          <div className="grid grid-cols-3 gap-2">
            {[
              { label: "Weekly", val: "weekly" },
              { label: "Fortnightly", val: "fortnightly" },
              { label: "One-Off", val: "one-off" }
            ].map((f) => (
              <button
                key={f.val}
                type="button"
                onClick={() => setFrequency(f.val)}
                className={`py-1.5 px-2 rounded-lg border text-center font-medium transition-all ${
                  frequency === f.val
                    ? "bg-[#102B4E] text-white border-[#102B4E]"
                    : "bg-white text-slate-700 border-slate-200 hover:bg-slate-100"
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Result Display */}
      <div className="bg-white rounded-2xl p-4 border border-blue-100 shadow-sm flex items-center justify-between">
        <div>
          <div className="text-[11px] text-slate-500 font-medium">Estimated Duration</div>
          <div className="text-base font-bold text-slate-900">~{hours} hrs / visit</div>
        </div>
        <div className="text-right">
          <div className="text-[11px] text-slate-500 font-medium">Ballpark Range</div>
          <div className="text-xl font-extrabold text-[#102B4E]">£{estimatedCost - 5} - £{estimatedCost + 10}</div>
        </div>
      </div>

      <div className="text-[11px] text-slate-500 flex items-start gap-1.5 leading-snug">
        <Info className="w-3.5 h-3.5 text-[#28ABE3] shrink-0 mt-0.5" />
        <span>Official quotes are confirmed after assessing specific property condition, materials, and agreed checklist tasks.</span>
      </div>
    </div>
  );
}
