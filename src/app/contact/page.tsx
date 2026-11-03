import React from "react";
import type { Metadata } from "next";
import Link from "next/link";
import {
  MapPin,
  Phone,
  Mail,
  Clock,
  ArrowRight,
  MessageCircle,
  ShieldCheck,
  CheckCircle2
} from "lucide-react";
import { ContactForm } from "@/components/contact/ContactForm";
import { BRAND_DETAILS } from "@/lib/services-data";
import { SparkleIcon } from "@/components/ui/SparkleIcon";
import { InstagramIcon } from "@/components/ui/InstagramIcon";

export const metadata: Metadata = {
  title: "Contact Us | Exclusive Cleaning Solutions Bristol",
  description:
    "Contact Exclusive Cleaning Solutions in Bristol. Call +44 7848 116898 or email contactus@exclusivecleaningsolutions.co.uk. 195 Long Down Avenue, Bristol, BS16 1GE.",
};

export default function ContactPage() {
  return (
    <div className="flex flex-col min-h-screen bg-slate-50">
      
      {/* Page Hero */}
      <section className="bg-gradient-to-b from-[#F0F6FC] via-white to-slate-50 py-16 sm:py-20 border-b border-slate-200/80 relative overflow-hidden">
        <div className="absolute inset-0 bg-sparkle-pattern opacity-[0.03] pointer-events-none" />

        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 text-center relative z-10 space-y-4">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white border border-[#28ABE3]/30 shadow-xs text-xs font-semibold text-[#102B4E]">
            <SparkleIcon size={12} color="#28ABE3" />
            <span>BRISTOL CUSTOMER CARE</span>
          </div>

          <h1 className="text-4xl sm:text-5xl font-extrabold tracking-tight text-slate-900">
            We&apos;re Here to Help.
          </h1>

          <p className="text-base sm:text-lg text-slate-600 max-w-2xl mx-auto leading-relaxed">
            Have a question about our cleaning services or need help deciding which option is right for you? Get in touch with Exclusive Cleaning Solutions.
          </p>
        </div>
      </section>

      {/* Main Grid: Contact Details & Form */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16 flex-1">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
          
          {/* Left Column: Contact Cards & Map */}
          <div className="lg:col-span-5 space-y-6">
            
            {/* Quick Contact Cards */}
            <div className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200/90 shadow-sm space-y-6">
              <h3 className="text-base font-bold text-slate-900 border-b border-slate-100 pb-3 flex items-center gap-2">
                <SparkleIcon size={14} color="#28ABE3" />
                Contact Details
              </h3>

              <div className="space-y-4 text-xs sm:text-sm text-slate-600">
                {/* Address */}
                <div className="flex items-start gap-3.5">
                  <div className="w-9 h-9 rounded-xl bg-blue-50 text-[#102B4E] flex items-center justify-center shrink-0">
                    <MapPin className="w-4 h-4 text-[#28ABE3]" />
                  </div>
                  <div>
                    <span className="font-semibold text-slate-900 block">Office Address</span>
                    <span className="text-slate-600">{BRAND_DETAILS.address}</span>
                  </div>
                </div>

                {/* Telephone */}
                <div className="flex items-start gap-3.5">
                  <div className="w-9 h-9 rounded-xl bg-blue-50 text-[#102B4E] flex items-center justify-center shrink-0">
                    <Phone className="w-4 h-4 text-[#28ABE3]" />
                  </div>
                  <div>
                    <span className="font-semibold text-slate-900 block">Phone & WhatsApp</span>
                    <a
                      href={`tel:${BRAND_DETAILS.phoneRaw}`}
                      className="text-[#102B4E] font-bold hover:text-[#28ABE3] transition-colors"
                    >
                      {BRAND_DETAILS.phone}
                    </a>
                    <div className="pt-1">
                      <a
                        href={BRAND_DETAILS.whatsappUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200 hover:bg-emerald-100 transition-colors"
                      >
                        <MessageCircle className="w-3 h-3 text-emerald-600" />
                        <span>Chat on WhatsApp</span>
                      </a>
                    </div>
                  </div>
                </div>

                {/* Email */}
                <div className="flex items-start gap-3.5">
                  <div className="w-9 h-9 rounded-xl bg-blue-50 text-[#102B4E] flex items-center justify-center shrink-0">
                    <Mail className="w-4 h-4 text-[#28ABE3]" />
                  </div>
                  <div>
                    <span className="font-semibold text-slate-900 block">Email Enquiries</span>
                    <a
                      href={`mailto:${BRAND_DETAILS.email}`}
                      className="text-slate-700 hover:text-[#102B4E] transition-colors break-all"
                    >
                      {BRAND_DETAILS.email}
                    </a>
                  </div>
                </div>

                {/* Operating Hours */}
                <div className="flex items-start gap-3.5 pt-3 border-t border-slate-100">
                  <div className="w-9 h-9 rounded-xl bg-blue-50 text-[#102B4E] flex items-center justify-center shrink-0">
                    <Clock className="w-4 h-4 text-[#28ABE3]" />
                  </div>
                  <div className="space-y-1 w-full">
                    <span className="font-semibold text-slate-900 block">Operating Hours</span>
                    {BRAND_DETAILS.operatingHours.map((slot, idx) => (
                      <div key={idx} className="flex justify-between text-xs">
                        <span className="text-slate-500">{slot.days}:</span>
                        <span className="font-medium text-slate-700">{slot.hours}</span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Instagram */}
                <div className="flex items-center gap-3.5 pt-3 border-t border-slate-100">
                  <div className="w-9 h-9 rounded-xl bg-blue-50 text-[#102B4E] flex items-center justify-center shrink-0">
                    <InstagramIcon className="w-4 h-4 text-[#28ABE3]" />
                  </div>
                  <div>
                    <span className="font-semibold text-slate-900 block">Instagram</span>
                    <a
                      href={BRAND_DETAILS.instagramUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-xs text-[#102B4E] hover:text-[#28ABE3] font-medium"
                    >
                      @{BRAND_DETAILS.instagram}
                    </a>
                  </div>
                </div>
              </div>
            </div>

            {/* Embedded Bristol Location Map */}
            <div className="bg-white rounded-3xl p-4 border border-slate-200/90 shadow-sm space-y-3">
              <div className="flex items-center justify-between px-2 pt-1">
                <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-[#28ABE3]" />
                  <span>Bristol Hub Location</span>
                </span>
                <span className="text-[11px] text-slate-500">BS16 1GE</span>
              </div>
              <div className="w-full h-56 rounded-2xl overflow-hidden border border-slate-200 relative bg-slate-100">
                <iframe
                  title="Exclusive Cleaning Solutions Location Map"
                  src="https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d2483.565152865766!2d-2.5298818233816796!3d51.50284797181347!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x48718e001ba0270b%3A0xe7f9dbcfbc19a7ee!2s195%20Long%20Down%20Ave%2C%20Stoke%20Gifford%2C%20Bristol%20BS16%201GE%2C%20UK!5e0!3m2!1sen!2suk!4v1700000000000!5m2!1sen!2suk"
                  width="100%"
                  height="100%"
                  style={{ border: 0 }}
                  loading="lazy"
                  referrerPolicy="no-referrer-when-downgrade"
                  className="w-full h-full"
                />
              </div>
            </div>

            {/* Secondary CTA: Need a Cleaning Quote Instead? */}
            <div className="bg-gradient-to-br from-[#102B4E] to-[#0B203B] text-white rounded-3xl p-6 sm:p-7 shadow-lg space-y-3">
              <h3 className="text-base font-bold">Need a Cleaning Quote Instead?</h3>
              <p className="text-xs text-blue-200 leading-relaxed">
                If you already know what service you require, complete our dedicated quote form for faster scheduling and pricing.
              </p>
              <Link
                href="/quote"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-white text-[#102B4E] text-xs font-bold hover:bg-blue-50 transition-colors shadow-sm"
              >
                <span>Request a Quote</span>
                <ArrowRight className="w-3.5 h-3.5 text-[#28ABE3]" />
              </Link>
            </div>

          </div>

          {/* Right Column: Contact Form */}
          <div className="lg:col-span-7">
            <ContactForm />
          </div>

        </div>
      </main>

    </div>
  );
}
