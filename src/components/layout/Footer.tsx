import React from "react";
import Link from "next/link";
import Image from "next/image";
import { Phone, Mail, MapPin, ShieldCheck, Clock } from "lucide-react";
import { BRAND_DETAILS, CLEANING_SERVICES } from "@/lib/services-data";
import { SparkleIcon } from "@/components/ui/SparkleIcon";
import { InstagramIcon } from "@/components/ui/InstagramIcon";

export function Footer() {
  const currentYear = new Date().getFullYear();

  return (
    <footer className="bg-[#102B4E] text-white border-t border-slate-800 relative overflow-hidden">
      {/* Subtle brand pattern overlay — extremely faint on dark bg */}
      <div className="absolute inset-0 bg-sparkle-pattern-dark opacity-[0.03] pointer-events-none" />

      {/* Main Footer Content */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-16 pb-12 relative z-10">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-10 lg:gap-8">
          
          {/* Column 1: Brand Info */}
          <div className="lg:col-span-4 space-y-4">
            <Link href="/" className="inline-block" aria-label="Exclusive Cleaning Solutions">
              <div className="relative h-11 w-48 sm:h-12 sm:w-52">
                <Image
                  src="/images/logo/exclusive-logo-white.png"
                  alt="Exclusive Cleaning Solutions"
                  fill
                  className="object-contain object-left"
                />
              </div>
            </Link>

            <p className="text-slate-300 text-xs sm:text-sm leading-relaxed max-w-sm font-normal">
              <strong className="text-white block font-semibold mb-1">Cleaning Beyond Expectations.</strong>
              Professional, reliable cleaning solutions for homes, workplaces, and rental properties across Bristol and surrounding areas.
            </p>

            <div className="pt-1 flex items-center gap-2 text-xs text-blue-200">
              <ShieldCheck className="w-4 h-4 text-[#28ABE3] shrink-0" />
              <span>Fully Vetted Staff • Strict Checklist Standards</span>
            </div>

            {/* Official Instagram Link */}
            <div className="pt-2">
              <a
                href={BRAND_DETAILS.instagramUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 text-xs text-slate-200 hover:text-white bg-white/10 hover:bg-white/15 px-3 py-1.5 rounded-full border border-white/15 transition-colors"
              >
                <InstagramIcon className="w-3.5 h-3.5 text-[#28ABE3]" />
                <span>@{BRAND_DETAILS.instagram}</span>
              </a>
            </div>
          </div>

          {/* Column 2: Quick Links */}
          <div className="lg:col-span-2 space-y-3">
            <h3 className="text-xs font-bold tracking-wider uppercase text-[#28ABE3] flex items-center gap-1.5">
              <SparkleIcon size={12} color="#28ABE3" />
              QUICK LINKS
            </h3>
            <ul className="space-y-2 text-xs sm:text-sm text-slate-300">
              <li>
                <Link href="/" className="hover:text-white transition-colors">
                  Home
                </Link>
              </li>
              <li>
                <Link href="/about" className="hover:text-white transition-colors">
                  About Us
                </Link>
              </li>
              <li>
                <Link href="/services" className="hover:text-white transition-colors">
                  Our Services
                </Link>
              </li>
              <li>
                <Link href="/quote" className="hover:text-white transition-colors font-semibold text-[#28ABE3]">
                  Request a Quote
                </Link>
              </li>
              <li>
                <Link href="/contact" className="hover:text-white transition-colors">
                  Contact Us
                </Link>
              </li>
            </ul>
          </div>

          {/* Column 3: 8 Cleaning Services */}
          <div className="lg:col-span-3 space-y-3">
            <h3 className="text-xs font-bold tracking-wider uppercase text-[#28ABE3] flex items-center gap-1.5">
              <SparkleIcon size={12} color="#28ABE3" />
              OUR SERVICES
            </h3>
            <ul className="space-y-2 text-xs text-slate-300">
              {CLEANING_SERVICES.map((service) => (
                <li key={service.id}>
                  <Link
                    href={`/services#${service.slug}`}
                    className="hover:text-[#28ABE3] transition-colors flex items-center justify-between group"
                  >
                    <span>{service.title}</span>
                    <span className="opacity-0 group-hover:opacity-100 transition-opacity text-[#28ABE3]">→</span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Column 4: Contact & Location */}
          <div className="lg:col-span-3 space-y-3">
            <h3 className="text-xs font-bold tracking-wider uppercase text-[#28ABE3] flex items-center gap-1.5">
              <SparkleIcon size={12} color="#28ABE3" />
              CONTACT
            </h3>
            
            <div className="space-y-3 text-xs text-slate-300">
              <div className="flex items-start gap-2.5">
                <MapPin className="w-4 h-4 text-[#28ABE3] shrink-0 mt-0.5" />
                <span className="leading-snug text-slate-200">
                  {BRAND_DETAILS.address}
                </span>
              </div>

              <div className="flex items-center gap-2.5">
                <Phone className="w-4 h-4 text-[#28ABE3] shrink-0" />
                <a
                  href={`tel:${BRAND_DETAILS.phoneRaw}`}
                  className="text-white hover:text-[#28ABE3] font-semibold transition-colors"
                >
                  {BRAND_DETAILS.phone}
                </a>
              </div>

              <div className="flex items-center gap-2.5">
                <Mail className="w-4 h-4 text-[#28ABE3] shrink-0" />
                <a
                  href={`mailto:${BRAND_DETAILS.email}`}
                  className="text-slate-200 hover:text-white transition-colors break-all"
                >
                  {BRAND_DETAILS.email}
                </a>
              </div>

              <div className="pt-2 border-t border-white/10 space-y-1 text-[11px] text-slate-400">
                <div className="flex items-center gap-1.5 text-slate-300 font-semibold">
                  <Clock className="w-3.5 h-3.5 text-[#28ABE3]" />
                  <span>Operating Hours</span>
                </div>
                {BRAND_DETAILS.operatingHours.map((slot, idx) => (
                  <div key={idx} className="flex justify-between">
                    <span>{slot.days}:</span>
                    <span className="text-slate-200">{slot.hours}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>

        </div>

        {/* Bottom Bar */}
        <div className="mt-14 pt-8 border-t border-white/15 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-300">
          <div>
            © {currentYear} Exclusive Cleaning Solutions. All rights reserved.
          </div>
          <div className="flex items-center gap-6">
            <Link href="/privacy" className="hover:text-white transition-colors">
              Privacy Policy
            </Link>
            <Link href="/cookies" className="hover:text-white transition-colors">
              Cookie Policy
            </Link>
            <span className="text-slate-400">Bristol, UK</span>
          </div>
        </div>
      </div>
    </footer>
  );
}
