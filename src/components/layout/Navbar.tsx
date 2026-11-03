"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { Phone, Mail, MapPin, Menu, X, ArrowRight } from "lucide-react";
import { BRAND_DETAILS } from "@/lib/services-data";
import { SparkleIcon } from "@/components/ui/SparkleIcon";

export function Navbar() {
  const [isScrolled, setIsScrolled] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const pathname = usePathname();

  useEffect(() => {
    const handleScroll = () => {
      setIsScrolled(window.scrollY > 15);
    };
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  useEffect(() => {
    setMobileMenuOpen(false);
  }, [pathname]);

  const navLinks = [
    { name: "Home", href: "/" },
    { name: "Services", href: "/services" },
    { name: "About Us", href: "/about" },
    { name: "Contact", href: "/contact" }
  ];

  return (
    <>
      {/* Top Utility Contact Bar */}
      <div className="bg-[#102B4E] text-white text-xs py-2 px-4 border-b border-[#28ABE3]/20 transition-all">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row justify-between items-center gap-2">
          <div className="flex items-center gap-4 flex-wrap justify-center sm:justify-start">
            <span className="flex items-center gap-1.5 text-blue-100">
              <MapPin className="w-3.5 h-3.5 text-[#28ABE3]" />
              <span>Bristol & Surrounding Areas (BS16 1GE)</span>
            </span>
            <span className="hidden md:inline-block text-blue-300">•</span>
            <a
              href={`mailto:${BRAND_DETAILS.email}`}
              className="hidden md:flex items-center gap-1.5 text-blue-100 hover:text-white transition-colors"
            >
              <Mail className="w-3.5 h-3.5 text-[#28ABE3]" />
              <span>{BRAND_DETAILS.email}</span>
            </a>
          </div>

          <div className="flex items-center gap-4">
            <span className="hidden lg:inline-flex items-center gap-1 text-[#28ABE3] font-medium">
              <SparkleIcon size={12} color="#28ABE3" />
              <span>Cleaning Beyond Expectations</span>
            </span>
            <a
              href={`tel:${BRAND_DETAILS.phoneRaw}`}
              className="inline-flex items-center gap-1.5 font-semibold text-white bg-white/10 hover:bg-white/20 px-2.5 py-0.5 rounded-full transition-all"
            >
              <Phone className="w-3 h-3 text-[#28ABE3]" />
              <span>{BRAND_DETAILS.phone}</span>
            </a>
          </div>
        </div>
      </div>

      {/* Main Header / Navigation */}
      <header
        className={`sticky top-0 z-50 w-full transition-all duration-300 bg-white ${
          isScrolled
            ? "shadow-sm border-b border-slate-200/80 py-3"
            : "border-b border-slate-100 py-4"
        }`}
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between gap-6">
            
            {/* Logo */}
            <Link
              href="/"
              className="flex items-center gap-2 shrink-0 focus:outline-none focus:ring-2 focus:ring-[#102B4E] rounded-lg p-0.5"
              aria-label="Exclusive Cleaning Solutions"
            >
              <div className="relative h-11 w-44 sm:h-12 sm:w-52 transition-transform hover:opacity-95">
                <Image
                  src="/images/logo/exclusive-logo.png"
                  alt="Exclusive Cleaning Solutions"
                  fill
                  className="object-contain object-left"
                  priority
                />
              </div>
            </Link>

            {/* Desktop Navigation Links */}
            <nav className="hidden md:flex items-center gap-2 lg:gap-3" aria-label="Main Navigation">
              {navLinks.map((link) => {
                const isActive = pathname === link.href;
                return (
                  <Link
                    key={link.name}
                    href={link.href}
                    className={`px-4 py-2 text-sm font-medium rounded-lg transition-all ${
                      isActive
                        ? "text-[#102B4E] font-semibold bg-[#EAF1F8]"
                        : "text-slate-700 hover:text-[#102B4E] hover:bg-slate-50"
                    }`}
                  >
                    {link.name}
                  </Link>
                );
              })}
            </nav>

            {/* Primary Desktop CTA */}
            <div className="hidden md:flex items-center gap-3 shrink-0">
              <Link
                href="/quote"
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl text-xs sm:text-sm font-bold tracking-wide uppercase text-white bg-[#102B4E] hover:bg-[#0B203B] shadow-sm hover:shadow-md transition-all active:scale-[0.98]"
              >
                <span>GET A FREE QUOTE</span>
                <ArrowRight className="w-4 h-4 text-[#28ABE3]" />
              </Link>
            </div>

            {/* Mobile Hamburger Button */}
            <div className="flex md:hidden items-center gap-2">
              <Link
                href="/quote"
                className="inline-flex items-center justify-center px-3 py-1.5 rounded-lg text-xs font-bold text-white bg-[#102B4E]"
              >
                QUOTE
              </Link>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
                className="p-2 rounded-lg text-slate-800 hover:text-[#102B4E] hover:bg-slate-100 focus:outline-none"
                aria-expanded={mobileMenuOpen}
                aria-label={mobileMenuOpen ? "Close menu" : "Open menu"}
              >
                {mobileMenuOpen ? (
                  <X className="w-6 h-6 text-slate-900" />
                ) : (
                  <Menu className="w-6 h-6 text-slate-900" />
                )}
              </button>
            </div>
          </div>
        </div>

        {/* Mobile Navigation Drawer */}
        {mobileMenuOpen && (
          <div className="md:hidden border-t border-slate-200 bg-white px-4 pt-4 pb-6 shadow-xl animate-fade-in-rise">
            <div className="flex flex-col space-y-2">
              {navLinks.map((link) => {
                const isActive = pathname === link.href;
                return (
                  <Link
                    key={link.name}
                    href={link.href}
                    onClick={() => setMobileMenuOpen(false)}
                    className={`flex items-center justify-between px-3.5 py-2.5 rounded-xl text-base font-medium transition-colors ${
                      isActive
                        ? "bg-[#EAF1F8] text-[#102B4E] font-semibold"
                        : "text-slate-800 hover:bg-slate-50"
                    }`}
                  >
                    <span>{link.name}</span>
                    {isActive && <SparkleIcon size={14} color="#28ABE3" />}
                  </Link>
                );
              })}

              <div className="pt-4 border-t border-slate-100 flex flex-col gap-3">
                <Link
                  href="/quote"
                  onClick={() => setMobileMenuOpen(false)}
                  className="w-full flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-[#102B4E] text-white font-bold text-sm tracking-wide uppercase text-center shadow"
                >
                  <span>GET A FREE QUOTE</span>
                  <ArrowRight className="w-4 h-4 text-[#28ABE3]" />
                </Link>

                <div className="bg-[#F5F7FA] p-3 rounded-xl text-xs space-y-1.5 text-slate-600">
                  <div className="flex items-center gap-2">
                    <Phone className="w-3.5 h-3.5 text-[#28ABE3]" />
                    <a href={`tel:${BRAND_DETAILS.phoneRaw}`} className="font-semibold text-slate-900">
                      {BRAND_DETAILS.phone}
                    </a>
                  </div>
                  <div className="flex items-center gap-2">
                    <Mail className="w-3.5 h-3.5 text-[#28ABE3]" />
                    <span>{BRAND_DETAILS.email}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <MapPin className="w-3.5 h-3.5 text-[#28ABE3]" />
                    <span>195 Long Down Avenue, Bristol</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </header>
    </>
  );
}
