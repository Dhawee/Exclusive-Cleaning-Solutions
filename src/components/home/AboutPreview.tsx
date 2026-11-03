import React from "react";
import Link from "next/link";
import Image from "next/image";
import { ArrowRight, Check } from "lucide-react";
import { SparkleIcon } from "@/components/ui/SparkleIcon";

export function AboutPreview() {
  return (
    <section className="py-16 sm:py-24 bg-white relative overflow-hidden" id="about-preview">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
          
          {/* Left Column: Professional Image */}
          <div className="lg:col-span-5 relative order-2 lg:order-1">
            <div className="relative aspect-[4/3] sm:aspect-square rounded-3xl overflow-hidden shadow-xl border border-slate-200 bg-slate-100">
              <Image
                src="https://images.unsplash.com/photo-1628177142898-93e36e4e3a50?auto=format&fit=crop&w=1000&q=85"
                alt="Exclusive Cleaning Solutions professional standard detailing"
                fill
                className="object-cover"
                sizes="(max-width: 1024px) 100vw, 40vw"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#102B4E]/75 via-transparent to-transparent pointer-events-none" />

              <div className="absolute bottom-6 left-6 right-6 bg-white/95 backdrop-blur-md rounded-2xl p-4 shadow-lg border border-slate-100">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-[#102B4E] text-white flex items-center justify-center shrink-0">
                    <SparkleIcon size={16} color="#28ABE3" />
                  </div>
                  <div>
                    <div className="text-xs font-bold text-[#102B4E]">Bristol Local Commitment</div>
                    <div className="text-[11px] text-slate-600 font-normal">195 Long Down Avenue, Bristol, BS16 1GE</div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Right Column: Copy & Link */}
          <div className="lg:col-span-7 space-y-6 order-1 lg:order-2">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#EAF1F8] text-xs font-bold tracking-wider uppercase text-[#102B4E]">
              <SparkleIcon size={12} color="#28ABE3" />
              <span>ABOUT EXCLUSIVE CLEANING SOLUTIONS</span>
            </div>

            <h2 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-[#171717]">
              Cleaning with Care. <br />
              <span className="text-[#102B4E]">Service with Purpose.</span>
            </h2>

            <div className="space-y-4 text-base text-slate-600 leading-relaxed font-normal">
              <p>
                At Exclusive Cleaning Solutions, we believe every space deserves to be clean, comfortable, and properly cared for.
              </p>
              <p>
                Our commitment to exclusive quality, trust and integrity, reliability, and customer-first service guides how we approach every cleaning assignment.
              </p>
              <p>
                From homes and offices to rental properties and specialist cleaning requirements, we aim to deliver a dependable experience that goes beyond the ordinary.
              </p>
            </div>

            <div className="pt-2 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs sm:text-sm text-slate-700">
              <div className="flex items-center gap-2">
                <div className="w-5 h-5 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                  <Check className="w-3.5 h-3.5" />
                </div>
                <span>Strict Checklist Verification</span>
              </div>
              <div className="flex items-center gap-2">
                <div className="w-5 h-5 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                  <Check className="w-3.5 h-3.5" />
                </div>
                <span>Vetted & Uniformed Staff</span>
              </div>
              <div className="flex items-center gap-2">
                <div className="w-5 h-5 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                  <Check className="w-3.5 h-3.5" />
                </div>
                <span>Transparent Upfront Quotes</span>
              </div>
              <div className="flex items-center gap-2">
                <div className="w-5 h-5 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                  <Check className="w-3.5 h-3.5" />
                </div>
                <span>Fully Insured Service</span>
              </div>
            </div>

            <div className="pt-4">
              <Link
                href="/about"
                className="inline-flex items-center gap-2 px-7 py-3.5 rounded-xl font-bold tracking-wide uppercase text-xs sm:text-sm text-white bg-[#102B4E] hover:bg-[#0B203B] shadow-sm transition-all"
              >
                <span>DISCOVER OUR APPROACH</span>
                <ArrowRight className="w-4 h-4 text-[#28ABE3]" />
              </Link>
            </div>

          </div>

        </div>
      </div>
    </section>
  );
}
