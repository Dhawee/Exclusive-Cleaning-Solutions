"use client";

import React, { useState, useEffect, useRef } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import {
  CheckCircle2,
  AlertCircle,
  Loader2,
  ShieldCheck,
  Send,
  Phone,
  Sparkles,
  Calendar,
  Building,
  Home,
  Clock
} from "lucide-react";
import { quoteFormSchema, QuoteFormData } from "@/lib/validation";
import { BRAND_DETAILS } from "@/lib/services-data";
import { SparkleIcon } from "@/components/ui/SparkleIcon";
import { getPublicBackendUrl } from "@/lib/backend-api";

interface AvailabilitySlot {
  startTime: string;
  endTime: string;
  label: string;
  remaining: number;
  available: boolean;
}

interface AvailabilityDay {
  date: string;
  isAvailable: boolean;
  reason?: string;
  slots: AvailabilitySlot[];
}

const SERVICE_OPTIONS = [
  { label: "Residential Cleaning", value: "Residential Cleaning", slug: "residential-cleaning" },
  { label: "Commercial Cleaning", value: "Commercial Cleaning", slug: "commercial-cleaning" },
  { label: "Deep Cleaning", value: "Deep Cleaning", slug: "deep-cleaning" },
  { label: "End-of-Tenancy / Moving Cleaning", value: "End-of-Tenancy / Moving Cleaning", slug: "end-of-tenancy-cleaning" },
  { label: "Airbnb / Short-Term Rental Cleaning", value: "Airbnb / Short-Term Rental Cleaning", slug: "airbnb-rental-cleaning" },
  { label: "Ironing Services", value: "Ironing Services", slug: "ironing-services" },
  { label: "Carpet Cleaning", value: "Carpet Cleaning", slug: "carpet-cleaning" },
  { label: "Oven Cleaning", value: "Oven Cleaning", slug: "oven-cleaning" },
  { label: "Multiple Services", value: "Multiple Services", slug: "multiple-services" },
  { label: "Other", value: "Other", slug: "other" }
];

const PROPERTY_TYPES = [
  "House",
  "Flat / Apartment",
  "Office",
  "Commercial Premises",
  "Rental Property",
  "Other"
];

const FREQUENCY_OPTIONS = [
  "One-Time Cleaning",
  "Weekly",
  "Fortnightly",
  "Monthly",
  "Occasional",
  "Not Sure Yet"
];

export function QuoteForm() {
  const searchParams = useSearchParams();
  const serviceParam = searchParams.get("service");

  const [formData, setFormData] = useState<Partial<QuoteFormData>>({
    fullName: "",
    email: "",
    phone: "",
    serviceType: "",
    propertyType: "",
    postcode: "",
    preferredDate: "",
    frequency: "",
    propertySize: "",
    additionalDetails: "",
    privacyConsent: false,
    marketingConsent: false
  });

  const [errors, setErrors] = useState<Record<string, string>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submissionSuccess, setSubmissionSuccess] = useState<boolean>(false);
  const [quoteReference, setQuoteReference] = useState<string>("");
  const [bookingReference, setBookingReference] = useState<string>("");
  const [apiErrorMessage, setApiErrorMessage] = useState<string>("");

  const [availability, setAvailability] = useState<AvailabilityDay[]>([]);
  const [selectedSlot, setSelectedSlot] = useState<AvailabilitySlot | null>(null);
  const [bookDirectly, setBookDirectly] = useState<boolean>(false);
  const idempotencyKeyRef = useRef<string | null>(null);

  const getOrCreateIdempotencyKey = () => {
    if (!idempotencyKeyRef.current) {
      idempotencyKeyRef.current =
        typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
          ? crypto.randomUUID()
          : `quote-${Date.now()}-${Math.random().toString(36).slice(2, 14)}`;
    }
    return idempotencyKeyRef.current;
  };

  useEffect(() => {
    const backendUrl = getPublicBackendUrl();
    if (!backendUrl) return;
    fetch(`${backendUrl}/api/public/availability?days=30`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.success && Array.isArray(d.availability)) {
          setAvailability(d.availability);
        }
      })
      .catch(() => {});
  }, []);

  // Pre-select service if passed in URL query param
  useEffect(() => {
    if (serviceParam) {
      const match = SERVICE_OPTIONS.find((s) => s.slug === serviceParam || s.value.toLowerCase().includes(serviceParam.toLowerCase()));
      if (match) {
        setFormData((prev) => ({ ...prev, serviceType: match.value }));
      }
    }
  }, [serviceParam]);

  const handleChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>
  ) => {
    const { name, value, type } = e.target;
    if (type === "checkbox") {
      const checked = (e.target as HTMLInputElement).checked;
      setFormData((prev) => ({ ...prev, [name]: checked }));
    } else {
      setFormData((prev) => ({ ...prev, [name]: value }));
    }

    // Clear field-specific error as user types
    if (errors[name]) {
      setErrors((prev) => {
        const next = { ...prev };
        delete next[name];
        return next;
      });
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    setApiErrorMessage("");
    setErrors({});

    // Client-side Zod validation
    const result = quoteFormSchema.safeParse(formData);
    if (!result.success) {
      const fieldErrors: Record<string, string> = {};
      result.error.issues.forEach((issue) => {
        if (issue.path[0]) {
          fieldErrors[issue.path[0].toString()] = issue.message;
        }
      });
      setErrors(fieldErrors);
      // Scroll to the first error
      window.scrollTo({ top: 300, behavior: "smooth" });
      return;
    }

    setIsSubmitting(true);

    try {
      const backendUrl = getPublicBackendUrl();
      const endpoint = backendUrl ? `${backendUrl}/api/public/quotes` : "/api/quote";
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...result.data,
          idempotencyKey: getOrCreateIdempotencyKey(),
          preferredTimeSlot: selectedSlot?.label || undefined,
          startTime: selectedSlot?.startTime || undefined,
          endTime: selectedSlot?.endTime || undefined,
          bookDirectly: Boolean(bookDirectly && selectedSlot && formData.preferredDate),
        })
      });

      const data = await response.json();

      if (response.ok && data.success) {
        idempotencyKeyRef.current = null;
        setSubmissionSuccess(true);
        setQuoteReference(data.quoteId || `ECS-${Date.now().toString().slice(-6)}`);
        if (data.bookingReference) setBookingReference(data.bookingReference);
        // Scroll to top of the success card
        window.scrollTo({ top: 200, behavior: "smooth" });
      } else {
        setApiErrorMessage(data.message || "Failed to submit enquiry. Please check your inputs.");
        if (data.errors) {
          const formatted: Record<string, string> = {};
          Object.keys(data.errors).forEach((key) => {
            formatted[key] = data.errors[key][0];
          });
          setErrors(formatted);
        }
      }
    } catch {
      setApiErrorMessage("Network connection error. Please try again or call us directly.");
    } finally {
      setIsSubmitting(false);
    }
  };

  if (submissionSuccess) {
    return (
      <div className="bg-white rounded-3xl p-8 sm:p-12 border border-slate-200 shadow-xl max-w-2xl mx-auto text-center space-y-6 animate-fade-in-rise">
        <div className="w-16 h-16 bg-emerald-50 text-emerald-600 rounded-full flex items-center justify-center mx-auto border border-emerald-200">
          <CheckCircle2 className="w-10 h-10" />
        </div>

        <div className="space-y-2">
          <span className="text-xs font-semibold tracking-wider uppercase text-emerald-600 bg-emerald-50 px-3 py-1 rounded-full border border-emerald-100">
            Enquiry Received
          </span>
          <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900">
            Thank You for Your Enquiry!
          </h2>
          <p className="text-slate-600 text-sm sm:text-base leading-relaxed">
            Your quote request has been submitted successfully. Our Bristol team will review the information provided and contact you regarding your cleaning requirements.
          </p>
        </div>

        {quoteReference && (
          <div className="bg-slate-50 rounded-2xl p-4 border border-slate-200 text-xs text-slate-700 space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-medium text-slate-500">Quote Reference ID:</span>
              <span className="font-mono font-bold text-[#102B4E] text-sm">{quoteReference}</span>
            </div>
            {bookingReference && (
              <div className="flex items-center justify-between pt-2 border-t border-slate-200">
                <span className="font-medium text-slate-500">Scheduled Booking Ref:</span>
                <span className="font-mono font-bold text-emerald-700 text-sm">{bookingReference}</span>
              </div>
            )}
          </div>
        )}

        <div className="bg-blue-50/70 rounded-2xl p-5 border border-blue-100 text-left space-y-3">
          <h4 className="text-xs font-bold uppercase tracking-wider text-[#102B4E] flex items-center gap-1.5">
            <SparkleIcon size={12} color="#28ABE3" />
            What Happens Next?
          </h4>
          <ul className="text-xs text-slate-600 space-y-1.5">
            <li className="flex items-start gap-2">
              <span className="font-bold text-[#102B4E]">1.</span>
              <span>Our team reviews your property details ({formData.postcode || "Bristol"}).</span>
            </li>
            <li className="flex items-start gap-2">
              <span className="font-bold text-[#102B4E]">2.</span>
              <span>We formulate a transparent, customized quote without hidden fees.</span>
            </li>
            <li className="flex items-start gap-2">
              <span className="font-bold text-[#102B4E]">3.</span>
              <span>We contact you via email ({formData.email}) or phone ({formData.phone}) to confirm the schedule.</span>
            </li>
          </ul>
        </div>

        <div className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-3">
          <Link
            href="/"
            className="w-full sm:w-auto px-6 py-3 rounded-xl font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 transition-colors text-xs sm:text-sm"
          >
            Return to Homepage
          </Link>
          <a
            href={`tel:${BRAND_DETAILS.phoneRaw}`}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl font-semibold text-white bg-[#102B4E] hover:bg-[#0B203B] transition-colors text-xs sm:text-sm"
          >
            <Phone className="w-3.5 h-3.5 text-[#28ABE3]" />
            <span>Speak with us directly</span>
          </a>
        </div>
      </div>
    );
  }

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      className="bg-white rounded-3xl p-6 sm:p-10 border border-slate-200 shadow-xl space-y-8"
    >
      {/* Error alert if global API error */}
      {apiErrorMessage && (
        <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs sm:text-sm flex items-start gap-3">
          <AlertCircle className="w-5 h-5 shrink-0 mt-0.5 text-red-600" />
          <span>{apiErrorMessage}</span>
        </div>
      )}

      {/* Part 1: Personal Information */}
      <div className="space-y-4">
        <div className="border-b border-slate-100 pb-2 flex items-center justify-between">
          <h3 className="text-sm font-bold uppercase tracking-wider text-[#102B4E] flex items-center gap-2">
            <span className="w-6 h-6 rounded-full bg-blue-100 text-[#102B4E] text-xs flex items-center justify-center">1</span>
            Your Contact Information
          </h3>
          <span className="text-[11px] text-slate-400">* Required fields</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {/* Full Name */}
          <div className="sm:col-span-2 space-y-1">
            <label htmlFor="fullName" className="block text-xs font-semibold text-slate-800">
              Full Name <span className="text-red-500">*</span>
            </label>
            <input
              id="fullName"
              name="fullName"
              type="text"
              autoComplete="name"
              value={formData.fullName}
              onChange={handleChange}
              placeholder="e.g. Sarah Jenkins"
              className={`w-full px-4 py-2.5 rounded-xl border text-sm transition-all focus:outline-none ${
                errors.fullName
                  ? "border-red-400 bg-red-50/30 focus:ring-2 focus:ring-red-400"
                  : "border-slate-300 focus:border-[#102B4E] focus:ring-2 focus:ring-blue-100"
              }`}
            />
            {errors.fullName && (
              <p className="text-red-600 text-xs mt-1 flex items-center gap-1">
                <AlertCircle className="w-3.5 h-3.5" /> {errors.fullName}
              </p>
            )}
          </div>

          {/* Email Address */}
          <div className="space-y-1">
            <label htmlFor="email" className="block text-xs font-semibold text-slate-800">
              Email Address <span className="text-red-500">*</span>
            </label>
            <input
              id="email"
              name="email"
              type="email"
              autoComplete="email"
              value={formData.email}
              onChange={handleChange}
              placeholder="sarah@example.com"
              className={`w-full px-4 py-2.5 rounded-xl border text-sm transition-all focus:outline-none ${
                errors.email
                  ? "border-red-400 bg-red-50/30 focus:ring-2 focus:ring-red-400"
                  : "border-slate-300 focus:border-[#102B4E] focus:ring-2 focus:ring-blue-100"
              }`}
            />
            {errors.email && (
              <p className="text-red-600 text-xs mt-1 flex items-center gap-1">
                <AlertCircle className="w-3.5 h-3.5" /> {errors.email}
              </p>
            )}
          </div>

          {/* Phone Number */}
          <div className="space-y-1">
            <label htmlFor="phone" className="block text-xs font-semibold text-slate-800">
              Phone Number <span className="text-red-500">*</span>
            </label>
            <input
              id="phone"
              name="phone"
              type="tel"
              autoComplete="tel"
              value={formData.phone}
              onChange={handleChange}
              placeholder="07123 456789"
              className={`w-full px-4 py-2.5 rounded-xl border text-sm transition-all focus:outline-none ${
                errors.phone
                  ? "border-red-400 bg-red-50/30 focus:ring-2 focus:ring-red-400"
                  : "border-slate-300 focus:border-[#102B4E] focus:ring-2 focus:ring-blue-100"
              }`}
            />
            {errors.phone && (
              <p className="text-red-600 text-xs mt-1 flex items-center gap-1">
                <AlertCircle className="w-3.5 h-3.5" /> {errors.phone}
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Part 2: Service & Property Details */}
      <div className="space-y-4">
        <div className="border-b border-slate-100 pb-2">
          <h3 className="text-sm font-bold uppercase tracking-wider text-[#102B4E] flex items-center gap-2">
            <span className="w-6 h-6 rounded-full bg-blue-100 text-[#102B4E] text-xs flex items-center justify-center">2</span>
            Service Requirements & Property Details
          </h3>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {/* Service Type */}
          <div className="space-y-1">
            <label htmlFor="serviceType" className="block text-xs font-semibold text-slate-800">
              Type of Service <span className="text-red-500">*</span>
            </label>
            <select
              id="serviceType"
              name="serviceType"
              value={formData.serviceType}
              onChange={handleChange}
              className={`w-full px-4 py-2.5 rounded-xl border text-sm bg-white transition-all focus:outline-none ${
                errors.serviceType
                  ? "border-red-400 bg-red-50/30 focus:ring-2 focus:ring-red-400"
                  : "border-slate-300 focus:border-[#102B4E] focus:ring-2 focus:ring-blue-100"
              }`}
            >
              <option value="">Select a service...</option>
              {SERVICE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
            {errors.serviceType && (
              <p className="text-red-600 text-xs mt-1 flex items-center gap-1">
                <AlertCircle className="w-3.5 h-3.5" /> {errors.serviceType}
              </p>
            )}
          </div>

          {/* Property Type */}
          <div className="space-y-1">
            <label htmlFor="propertyType" className="block text-xs font-semibold text-slate-800">
              Property Type (Optional)
            </label>
            <select
              id="propertyType"
              name="propertyType"
              value={formData.propertyType}
              onChange={handleChange}
              className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-sm bg-white focus:outline-none focus:border-[#102B4E] focus:ring-2 focus:ring-blue-100"
            >
              <option value="">Select property type...</option>
              {PROPERTY_TYPES.map((type) => (
                <option key={type} value={type}>
                  {type}
                </option>
              ))}
            </select>
          </div>

          {/* Postcode */}
          <div className="space-y-1">
            <label htmlFor="postcode" className="block text-xs font-semibold text-slate-800">
              Property Postcode <span className="text-red-500">*</span>
            </label>
            <input
              id="postcode"
              name="postcode"
              type="text"
              value={formData.postcode}
              onChange={handleChange}
              placeholder="e.g. BS16 1GE"
              className={`w-full px-4 py-2.5 rounded-xl border text-sm uppercase transition-all focus:outline-none ${
                errors.postcode
                  ? "border-red-400 bg-red-50/30 focus:ring-2 focus:ring-red-400"
                  : "border-slate-300 focus:border-[#102B4E] focus:ring-2 focus:ring-blue-100"
              }`}
            />
            {errors.postcode && (
              <p className="text-red-600 text-xs mt-1 flex items-center gap-1">
                <AlertCircle className="w-3.5 h-3.5" /> {errors.postcode}
              </p>
            )}
          </div>

          {/* Cleaning Frequency */}
          <div className="space-y-1">
            <label htmlFor="frequency" className="block text-xs font-semibold text-slate-800">
              Cleaning Frequency (Optional)
            </label>
            <select
              id="frequency"
              name="frequency"
              value={formData.frequency}
              onChange={handleChange}
              className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-sm bg-white focus:outline-none focus:border-[#102B4E] focus:ring-2 focus:ring-blue-100"
            >
              <option value="">Select frequency...</option>
              {FREQUENCY_OPTIONS.map((freq) => (
                <option key={freq} value={freq}>
                  {freq}
                </option>
              ))}
            </select>
          </div>

          {/* Preferred Date & Live Available Time Slots */}
          <div className="space-y-1">
            <label htmlFor="preferredDate" className="block text-xs font-semibold text-slate-800">
              Preferred Start Date (Optional)
            </label>
            {availability.length > 0 ? (
              <select
                id="preferredDate"
                name="preferredDate"
                value={formData.preferredDate}
                onChange={(e) => {
                  handleChange(e);
                  setSelectedSlot(null);
                  setBookDirectly(false);
                }}
                className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-sm bg-white focus:outline-none focus:border-[#102B4E] focus:ring-2 focus:ring-blue-100"
              >
                <option value="">Select an available date...</option>
                {availability
                  .filter((d) => d.isAvailable)
                  .map((d) => (
                    <option key={d.date} value={d.date}>
                      {new Date(`${d.date}T00:00:00Z`).toLocaleDateString("en-GB", {
                        weekday: "short",
                        day: "numeric",
                        month: "short",
                        year: "numeric",
                        timeZone: "UTC",
                      })}
                    </option>
                  ))}
              </select>
            ) : (
              <input
                id="preferredDate"
                name="preferredDate"
                type="date"
                value={formData.preferredDate}
                onChange={handleChange}
                className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-sm bg-white focus:outline-none focus:border-[#102B4E] focus:ring-2 focus:ring-blue-100"
              />
            )}
          </div>

          {formData.preferredDate &&
            (() => {
              const dayObj = availability.find((d) => d.date === formData.preferredDate);
              if (!dayObj || dayObj.slots.length === 0) return null;
              const openSlots = dayObj.slots.filter((s) => s.available);
              return (
                <div className="sm:col-span-2 space-y-2 bg-slate-50 p-4 rounded-2xl border border-slate-200">
                  <div className="text-xs font-semibold text-slate-800">
                    Available Cleaning Time Slots for {formData.preferredDate}:
                  </div>
                  {openSlots.length === 0 ? (
                    <p className="text-xs text-amber-700">No slots remaining on this date. Please choose another date.</p>
                  ) : (
                    <>
                      <div className="flex flex-wrap gap-2">
                        {dayObj.slots.map((slot) => (
                          <button
                            key={slot.label}
                            type="button"
                            disabled={!slot.available}
                            onClick={() => setSelectedSlot(slot)}
                            className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-all ${
                              !slot.available
                                ? "bg-slate-100 text-slate-400 border-slate-200 line-through cursor-not-allowed"
                                : selectedSlot?.label === slot.label
                                  ? "bg-[#102B4E] text-white border-[#102B4E]"
                                  : "bg-white text-slate-700 border-slate-300 hover:border-[#102B4E]"
                            }`}
                          >
                            {slot.label}
                          </button>
                        ))}
                      </div>
                      {selectedSlot && (
                        <label className="flex items-center gap-2 text-xs text-slate-700 pt-1">
                          <input
                            type="checkbox"
                            checked={bookDirectly}
                            onChange={(e) => setBookDirectly(e.target.checked)}
                            className="h-4 w-4 rounded border-slate-300 text-[#102B4E]"
                          />
                          <span>Reserve &amp; schedule this time slot immediately alongside my quote</span>
                        </label>
                      )}
                    </>
                  )}
                </div>
              );
            })()}

          {/* Property Size / Rooms */}
          <div className="space-y-1">
            <label htmlFor="propertySize" className="block text-xs font-semibold text-slate-800">
              Property Size / Number of Rooms (Optional)
            </label>
            <input
              id="propertySize"
              name="propertySize"
              type="text"
              value={formData.propertySize}
              onChange={handleChange}
              placeholder="e.g. 3 Bedrooms, 2 Bathrooms"
              className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:border-[#102B4E] focus:ring-2 focus:ring-blue-100"
            />
          </div>

          {/* Additional Details */}
          <div className="sm:col-span-2 space-y-1">
            <label htmlFor="additionalDetails" className="block text-xs font-semibold text-slate-800">
              Additional Details (Optional)
            </label>
            <textarea
              id="additionalDetails"
              name="additionalDetails"
              rows={3}
              value={formData.additionalDetails}
              onChange={handleChange}
              placeholder="Tell us more about the property, the areas you would like cleaned, and any specific requirements."
              className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:border-[#102B4E] focus:ring-2 focus:ring-blue-100"
            />
          </div>
        </div>
      </div>

      {/* Part 3: Privacy & Submission Consent */}
      <div className="space-y-3 pt-2 border-t border-slate-100">
        
        {/* Required Privacy Policy Checkbox */}
        <div className="flex items-start gap-3">
          <input
            id="privacyConsent"
            name="privacyConsent"
            type="checkbox"
            checked={Boolean(formData.privacyConsent)}
            onChange={handleChange}
            className="mt-1 h-4 w-4 rounded border-slate-300 text-[#102B4E] focus:ring-[#102B4E]"
          />
          <label htmlFor="privacyConsent" className="text-xs text-slate-600 leading-normal">
            I understand and agree that Exclusive Cleaning Solutions will process my enquiry information in accordance with their{" "}
            <Link href="/privacy" className="text-[#102B4E] underline font-medium hover:text-[#28ABE3]">
              Privacy Policy
            </Link>{" "}
            to provide a cleaning quotation and arrange services. <span className="text-red-500">*</span>
          </label>
        </div>
        {errors.privacyConsent && (
          <p className="text-red-600 text-xs flex items-center gap-1 pl-7">
            <AlertCircle className="w-3.5 h-3.5" /> {errors.privacyConsent}
          </p>
        )}

        {/* Optional Marketing Checkbox - strictly unticked by default */}
        <div className="flex items-start gap-3">
          <input
            id="marketingConsent"
            name="marketingConsent"
            type="checkbox"
            checked={Boolean(formData.marketingConsent)}
            onChange={handleChange}
            className="mt-1 h-4 w-4 rounded border-slate-300 text-[#102B4E] focus:ring-[#102B4E]"
          />
          <label htmlFor="marketingConsent" className="text-xs text-slate-500 leading-normal">
            Optional: Keep me informed of seasonal cleaning tips and occasional promotional offers. (You can unsubscribe at any time).
          </label>
        </div>
      </div>

      {/* Submit Button */}
      <div className="pt-2">
        <button
          type="submit"
          disabled={isSubmitting}
          className="w-full flex items-center justify-center gap-2.5 px-8 py-4 rounded-xl font-bold text-white bg-[#102B4E] hover:bg-[#0B203B] shadow-lg shadow-blue-900/15 transition-all duration-200 active:scale-[0.99] disabled:opacity-60 disabled:cursor-not-allowed text-base"
        >
          {isSubmitting ? (
            <>
              <Loader2 className="w-5 h-5 animate-spin text-[#28ABE3]" />
              <span>Processing Your Enquiry...</span>
            </>
          ) : (
            <>
              <span>Request My Quote</span>
              <Send className="w-4 h-4 text-[#28ABE3]" />
            </>
          )}
        </button>

        <p className="text-center text-[11px] text-slate-400 mt-3 flex items-center justify-center gap-1.5">
          <ShieldCheck className="w-3.5 h-3.5 text-[#28ABE3]" />
          <span>No obligation • Strict confidentiality • Fast response from our Bristol team</span>
        </p>
      </div>
    </form>
  );
}
