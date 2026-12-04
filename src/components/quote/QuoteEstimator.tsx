"use client";

import React, { useEffect, useState } from "react";
import { Calculator, Info } from "lucide-react";
import { getPublicBackendUrl } from "@/lib/backend-api";

interface EstimatorOption {
  key: string;
  label: string;
  multiplier?: number;
  hourlyRate?: number;
  active: boolean;
}

interface EstimatorConfig {
  baseHours: number;
  bedroomIncrementHours: number;
  bathroomIncrementHours: number;
  minHours: number;
  minBedrooms: number;
  maxBedrooms: number;
  minBathrooms: number;
  maxBathrooms: number;
  serviceMultipliers: EstimatorOption[];
  frequencyRates: EstimatorOption[];
  rangeLowerOffset: number;
  rangeUpperOffset: number;
  currencySymbol: string;
  guideBadge: string;
  subtitle: string;
  disclaimer: string;
}

const DEFAULT_CONFIG: EstimatorConfig = {
  baseHours: 2.0,
  bedroomIncrementHours: 0.75,
  bathroomIncrementHours: 0.5,
  minHours: 2.0,
  minBedrooms: 1,
  maxBedrooms: 5,
  minBathrooms: 1,
  maxBathrooms: 4,
  serviceMultipliers: [
    { key: "residential", label: "Regular", multiplier: 1.0, active: true },
    { key: "deep", label: "Deep Clean", multiplier: 1.6, active: true },
    { key: "end-of-tenancy", label: "End of Tenancy", multiplier: 1.8, active: true },
  ],
  frequencyRates: [
    { key: "weekly", label: "Weekly", hourlyRate: 18.5, active: true },
    { key: "fortnightly", label: "Fortnightly", hourlyRate: 19.5, active: true },
    { key: "one-off", label: "One-Off", hourlyRate: 22.0, active: true },
  ],
  rangeLowerOffset: 5,
  rangeUpperOffset: 10,
  currencySymbol: "£",
  guideBadge: "Guide Only",
  subtitle: "Quick Bristol benchmark calculation",
  disclaimer:
    "Official quotes are confirmed after assessing specific property condition, materials, and agreed checklist tasks.",
};

export function QuoteEstimator() {
  const [config, setConfig] = useState<EstimatorConfig>(DEFAULT_CONFIG);
  const [bedroomsInput, setBedroomsInput] = useState<string>("2");
  const [bathroomsInput, setBathroomsInput] = useState<string>("1");
  const [serviceType, setServiceType] = useState<string>("residential");
  const [frequency, setFrequency] = useState<string>("weekly");

  useEffect(() => {
    const baseUrl = getPublicBackendUrl();
    if (!baseUrl) return;
    fetch(`${baseUrl}/api/public/estimator`, { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.success && data.settings) {
          setConfig(data.settings);
          const activeSvcs = (data.settings.serviceMultipliers || []).filter((s: EstimatorOption) => s.active);
          if (activeSvcs.length > 0 && !activeSvcs.some((s: EstimatorOption) => s.key === serviceType)) {
            setServiceType(activeSvcs[0].key);
          }
          const activeFreqs = (data.settings.frequencyRates || []).filter((f: EstimatorOption) => f.active);
          if (activeFreqs.length > 0 && !activeFreqs.some((f: EstimatorOption) => f.key === frequency)) {
            setFrequency(activeFreqs[0].key);
          }
        }
      })
      .catch(() => {
        // Gracefully keep default config if backend is unreachable
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const activeServices = config.serviceMultipliers.filter((s) => s.active);
  const activeFrequencies = config.frequencyRates.filter((f) => f.active);

  const bedrooms = Math.min(
    config.maxBedrooms,
    Math.max(config.minBedrooms, Number.parseInt(bedroomsInput || String(config.minBedrooms), 10) || config.minBedrooms)
  );
  const bathrooms = Math.min(
    config.maxBathrooms,
    Math.max(config.minBathrooms, Number.parseInt(bathroomsInput || String(config.minBathrooms), 10) || config.minBathrooms)
  );

  // Ballpark hourly / rate estimate using live admin-configured parameters
  const calculateEstimate = () => {
    let baseHours = config.baseHours;

    // Room factors
    baseHours += (bedrooms - 1) * config.bedroomIncrementHours;
    baseHours += (bathrooms - 1) * config.bathroomIncrementHours;

    const svcMatch = activeServices.find((s) => s.key === serviceType) || activeServices[0];
    const multiplier = svcMatch?.multiplier ?? 1.0;

    const totalHours = Math.max(config.minHours, Math.round(baseHours * multiplier * 2) / 2);

    const freqMatch = activeFrequencies.find((f) => f.key === frequency) || activeFrequencies[0];
    const hourlyRate = freqMatch?.hourlyRate ?? 22.0;
    const estimatedCost = Math.round(totalHours * hourlyRate);

    return {
      hours: totalHours,
      estimatedCost,
      hourlyRate,
      svcLabel: svcMatch?.label || "Regular",
      freqLabel: freqMatch?.label || "Standard",
    };
  };

  const { hours, estimatedCost, hourlyRate, svcLabel, freqLabel } = calculateEstimate();

  return (
    <div className="bg-gradient-to-br from-blue-50/60 to-slate-50 rounded-3xl p-6 sm:p-8 border border-blue-200/80 shadow-md space-y-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-[#102B4E] text-white flex items-center justify-center">
            <Calculator className="w-5 h-5 text-[#28ABE3]" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-slate-900">Interactive Ballpark Estimator</h3>
            <p className="text-[11px] text-slate-500">{config.subtitle}</p>
          </div>
        </div>
        <span className="text-[10px] uppercase font-bold text-[#28ABE3] bg-white px-2.5 py-1 rounded-full border border-blue-100">
          {config.guideBadge}
        </span>
      </div>

      <div className="space-y-4 text-xs">
        {/* Bedrooms & Bathrooms direct numeric entry */}
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor="est-bedrooms" className="block font-semibold text-slate-700 mb-1.5">
              Bedrooms ({config.minBedrooms}–{config.maxBedrooms}):
            </label>
            <input
              id="est-bedrooms"
              type="number"
              inputMode="numeric"
              step={1}
              min={config.minBedrooms}
              max={config.maxBedrooms}
              value={bedroomsInput}
              onChange={(e) => setBedroomsInput(e.target.value.replace(/[^\d]/g, ""))}
              onBlur={() => setBedroomsInput(String(bedrooms))}
              className="w-full py-2 px-3 rounded-lg border border-slate-200 bg-white font-bold text-[#102B4E] focus:outline-none focus:border-[#102B4E]"
            />
          </div>
          <div>
            <label htmlFor="est-bathrooms" className="block font-semibold text-slate-700 mb-1.5">
              Bathrooms ({config.minBathrooms}–{config.maxBathrooms}):
            </label>
            <input
              id="est-bathrooms"
              type="number"
              inputMode="numeric"
              step={1}
              min={config.minBathrooms}
              max={config.maxBathrooms}
              value={bathroomsInput}
              onChange={(e) => setBathroomsInput(e.target.value.replace(/[^\d]/g, ""))}
              onBlur={() => setBathroomsInput(String(bathrooms))}
              className="w-full py-2 px-3 rounded-lg border border-slate-200 bg-white font-bold text-[#102B4E] focus:outline-none focus:border-[#102B4E]"
            />
          </div>
        </div>

        {/* Service Type */}
        <div>
          <span className="font-semibold text-slate-700 block mb-1.5">Cleaning Standard:</span>
          <div className="grid grid-cols-3 gap-2">
            {activeServices.map((s) => (
              <button
                key={s.key}
                type="button"
                onClick={() => setServiceType(s.key)}
                className={`py-1.5 px-2 rounded-lg border text-center font-medium transition-all ${
                  serviceType === s.key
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
            {activeFrequencies.map((f) => (
              <button
                key={f.key}
                type="button"
                onClick={() => setFrequency(f.key)}
                className={`py-1.5 px-2 rounded-lg border text-center font-medium transition-all ${
                  frequency === f.key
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
      <div className="bg-white rounded-2xl p-4 border border-blue-100 shadow-sm space-y-2">
        <div className="flex items-center justify-between">
          <div>
            <div className="text-[11px] text-slate-500 font-medium">Estimated Duration</div>
            <div className="text-base font-bold text-slate-900">~{hours} hrs / visit</div>
          </div>
          <div className="text-right">
            <div className="text-[11px] text-slate-500 font-medium">Ballpark Range</div>
            <div className="text-xl font-extrabold text-[#102B4E]">
              {config.currencySymbol}{Math.max(0, estimatedCost - config.rangeLowerOffset)} -{" "}
              {config.currencySymbol}{estimatedCost + config.rangeUpperOffset}
            </div>
          </div>
        </div>
        <div className="text-[11px] text-slate-500 border-t border-slate-100 pt-2">
          Includes {bedrooms} {bedrooms === 1 ? "bedroom" : "bedrooms"}, {bathrooms}{" "}
          {bathrooms === 1 ? "bathroom" : "bathrooms"} ({svcLabel}, {freqLabel} rate at{" "}
          {config.currencySymbol}
          {hourlyRate.toFixed(2)}/hr).
        </div>
      </div>

      <div className="text-[11px] text-slate-500 flex items-start gap-1.5 leading-snug">
        <Info className="w-3.5 h-3.5 text-[#28ABE3] shrink-0 mt-0.5" />
        <span>{config.disclaimer}</span>
      </div>
    </div>
  );
}
