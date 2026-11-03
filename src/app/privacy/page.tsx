import React from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { ShieldCheck, Mail, MapPin, Phone } from "lucide-react";
import { BRAND_DETAILS } from "@/lib/services-data";
import { SparkleIcon } from "@/components/ui/SparkleIcon";

export const metadata: Metadata = {
  title: "Privacy Policy | Exclusive Cleaning Solutions",
  description:
    "Privacy Policy for Exclusive Cleaning Solutions. How we collect, process, and protect your personal data in accordance with UK GDPR.",
};

export default function PrivacyPolicyPage() {
  const lastUpdated = "November 2026";

  return (
    <div className="flex flex-col min-h-screen bg-slate-50">
      
      {/* Header */}
      <section className="bg-gradient-to-b from-[#F0F6FC] via-white to-slate-50 py-14 border-b border-slate-200/80">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 text-center space-y-3">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white border border-[#28ABE3]/30 text-xs font-semibold text-[#102B4E]">
            <SparkleIcon size={12} color="#28ABE3" />
            <span>DATA PROTECTION & PRIVACY</span>
          </div>

          <h1 className="text-3xl sm:text-4xl font-extrabold text-slate-900">
            Privacy Policy
          </h1>

          <p className="text-xs sm:text-sm text-slate-500">
            Last Updated: {lastUpdated} • Compliant with UK GDPR & the Data Protection Act 2018
          </p>
        </div>
      </section>

      {/* Main Content */}
      <main className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-12 flex-1">
        <article className="bg-white rounded-3xl p-8 sm:p-12 border border-slate-200 shadow-sm space-y-8 text-slate-700 text-sm leading-relaxed">
          
          <section className="space-y-3">
            <h2 className="text-xl font-bold text-slate-900 flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-[#28ABE3]" />
              1. Introduction & Overview
            </h2>
            <p>
              Exclusive Cleaning Solutions (&ldquo;we&rdquo;, &ldquo;our&rdquo;, or &ldquo;us&rdquo;) is committed to respecting and protecting the privacy of our website visitors, clients, and prospective customers. This Privacy Policy sets out the basis on which any personal data we collect from you, or that you provide to us through our website (
              <a href={BRAND_DETAILS.websiteUrl} className="text-[#102B4E] underline">
                {BRAND_DETAILS.websiteUrl}
              </a>
              ), our quote request forms, or direct communications, will be handled.
            </p>
            <p>
              The data controller responsible for your personal information is:
            </p>
            <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 text-xs space-y-1">
              <strong className="text-slate-900 block text-sm">{BRAND_DETAILS.name}</strong>
              <p>{BRAND_DETAILS.address}</p>
              <p>Email: {BRAND_DETAILS.email}</p>
              <p>Telephone: {BRAND_DETAILS.phone}</p>
            </div>
          </section>

          <section className="space-y-3">
            <h2 className="text-xl font-bold text-slate-900">
              2. Information We Collect
            </h2>
            <p>
              We collect only the information necessary to evaluate your cleaning needs, generate accurate quotations, schedule cleaning sessions, and communicate with you:
            </p>
            <ul className="list-disc list-inside space-y-1.5 pl-2">
              <li>
                <strong>Identity & Contact Data:</strong> Full name, telephone number, and email address.
              </li>
              <li>
                <strong>Service & Property Data:</strong> Property postcode (e.g. BS16 1GE), property type (house, flat, commercial premises), estimated room count or square footage, preferred cleaning frequency, and specific requirements or access instructions.
              </li>
              <li>
                <strong>Communications Data:</strong> Records of enquiries, quote requests, feedback, or messages sent via our contact forms.
              </li>
              <li>
                <strong>Technical Data:</strong> Basic anonymised analytics (browser type, device type, general geographic region) used strictly to optimise website performance.
              </li>
            </ul>
          </section>

          <section className="space-y-3">
            <h2 className="text-xl font-bold text-slate-900">
              3. Legal Basis for Processing
            </h2>
            <p>
              Under the UK General Data Protection Regulation (UK GDPR), we rely on the following lawful bases:
            </p>
            <ul className="list-disc list-inside space-y-1.5 pl-2">
              <li>
                <strong>Performance of a Contract / Pre-Contract Steps:</strong> Processing your contact and property information to provide quotes and perform requested cleaning services.
              </li>
              <li>
                <strong>Legitimate Interests:</strong> Running and safeguarding our business operations, improving customer support, and answering enquiries.
              </li>
              <li>
                <strong>Consent:</strong> Where you explicitly opt in to receive occasional promotional updates or marketing communications. Consent can be withdrawn at any time.
              </li>
            </ul>
          </section>

          <section className="space-y-3">
            <h2 className="text-xl font-bold text-slate-900">
              4. How We Use and Share Your Information
            </h2>
            <p>
              We treat your information with total confidentiality. <strong>We do not sell, rent, or trade your personal details to third parties for marketing purposes.</strong>
            </p>
            <p>
              Information is only accessible by authorized Exclusive Cleaning Solutions personnel and vetted service team members who require it to perform the agreed cleaning work.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="text-xl font-bold text-slate-900">
              5. Data Retention & Security
            </h2>
            <p>
              We retain personal data only for as long as necessary to fulfill the purposes for which it was collected, including satisfying any legal, accounting, or reporting requirements. Enquiries that do not convert into bookings are deleted or anonymised periodically.
            </p>
            <p>
              We implement industry-standard technical and operational security measures, including HTTPS encryption, restricted internal access, and secure data storage to protect against unauthorized access, alteration, or disclosure.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="text-xl font-bold text-slate-900">
              6. Your Statutory Rights Under UK GDPR
            </h2>
            <p>
              You have the right to:
            </p>
            <ul className="list-disc list-inside space-y-1.5 pl-2">
              <li>Request access to copies of your personal information.</li>
              <li>Request rectification of inaccurate or incomplete information.</li>
              <li>Request erasure (&ldquo;right to be forgotten&rdquo;) of your personal data where no legal ground prevents it.</li>
              <li>Object to or restrict our processing of your personal information.</li>
              <li>Lodge a complaint with the UK Information Commissioner&apos;s Office (ICO) at <a href="https://ico.org.uk" target="_blank" rel="noopener noreferrer" className="text-[#102B4E] underline">ico.org.uk</a>.</li>
            </ul>
          </section>

          <section className="space-y-3">
            <h2 className="text-xl font-bold text-slate-900">
              7. Contacting Us Regarding Your Privacy
            </h2>
            <p>
              If you have any questions about this Privacy Policy or wish to exercise your rights, please contact our Bristol office:
            </p>
            <div className="pt-2 text-xs text-slate-600 space-y-1">
              <p><strong>Exclusive Cleaning Solutions</strong></p>
              <p>195 Long Down Avenue, Bristol, BS16 1GE, United Kingdom</p>
              <p>Email: <a href={`mailto:${BRAND_DETAILS.email}`} className="text-[#102B4E] underline">{BRAND_DETAILS.email}</a></p>
              <p>Phone: <a href={`tel:${BRAND_DETAILS.phoneRaw}`} className="text-[#102B4E] underline">{BRAND_DETAILS.phone}</a></p>
            </div>
          </section>

          <div className="pt-6 border-t border-slate-100 flex items-center justify-between">
            <Link
              href="/"
              className="text-xs font-semibold text-[#102B4E] hover:text-[#28ABE3] transition-colors"
            >
              ← Back to Homepage
            </Link>
            <Link
              href="/cookies"
              className="text-xs text-slate-500 hover:text-slate-800 transition-colors"
            >
              View Cookie Policy
            </Link>
          </div>

        </article>
      </main>

    </div>
  );
}
