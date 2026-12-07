"use client";

import React, { useState } from "react";
import Link from "next/link";
import { CheckCircle2, AlertCircle, Loader2, Send, ShieldCheck } from "lucide-react";
import { contactFormSchema, ContactFormData } from "@/lib/validation";
import { getPublicBackendUrl } from "@/lib/backend-api";

export function ContactForm() {
  const [formData, setFormData] = useState<Partial<ContactFormData>>({
    fullName: "",
    email: "",
    phone: "",
    subject: "",
    message: "",
    privacyConsent: false
  });

  const [errors, setErrors] = useState<Record<string, string>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submissionSuccess, setSubmissionSuccess] = useState<boolean>(false);
  const [apiErrorMessage, setApiErrorMessage] = useState<string>("");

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
    setApiErrorMessage("");
    setErrors({});

    const result = contactFormSchema.safeParse(formData);
    if (!result.success) {
      const fieldErrors: Record<string, string> = {};
      result.error.issues.forEach((issue) => {
        if (issue.path[0]) {
          fieldErrors[issue.path[0].toString()] = issue.message;
        }
      });
      setErrors(fieldErrors);
      return;
    }

    setIsSubmitting(true);

    try {
      const backendUrl = getPublicBackendUrl();
      const endpoint = backendUrl ? `${backendUrl}/api/public/contact` : "/api/contact";
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(result.data)
      });

      const data = await response.json();

      if (response.ok && data.success) {
        setSubmissionSuccess(true);
      } else {
        setApiErrorMessage(data.message || "Failed to send message. Please try again.");
      }
    } catch {
      setApiErrorMessage("Network connection error. Please try again or call us directly.");
    } finally {
      setIsSubmitting(false);
    }
  };

  if (submissionSuccess) {
    return (
      <div className="bg-white rounded-3xl p-8 border border-slate-200 shadow-xl text-center space-y-5 animate-fade-in-rise">
        <div className="w-14 h-14 bg-emerald-50 text-emerald-600 rounded-full flex items-center justify-center mx-auto border border-emerald-200">
          <CheckCircle2 className="w-8 h-8" />
        </div>
        <div className="space-y-1">
          <h3 className="text-xl font-bold text-slate-900">Message Sent Successfully!</h3>
          <p className="text-xs sm:text-sm text-slate-600 max-w-md mx-auto leading-relaxed">
            Thank you for reaching out. Our team at Exclusive Cleaning Solutions has received your message and will respond promptly to your enquiry.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setSubmissionSuccess(false);
            setFormData({
              fullName: "",
              email: "",
              phone: "",
              subject: "",
              message: "",
              privacyConsent: false
            });
          }}
          className="px-5 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold transition-colors"
        >
          Send Another Message
        </button>
      </div>
    );
  }

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200 shadow-xl space-y-5"
    >
      <div className="border-b border-slate-100 pb-3">
        <h3 className="text-lg font-bold text-slate-900">Send Us a Direct Message</h3>
        <p className="text-xs text-slate-500">We typically reply within a few business hours.</p>
      </div>

      {apiErrorMessage && (
        <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0 text-red-600" />
          <span>{apiErrorMessage}</span>
        </div>
      )}

      {/* Full Name */}
      <div className="space-y-1">
        <label htmlFor="fullName" className="block text-xs font-semibold text-slate-800">
          Full Name <span className="text-red-500">*</span>
        </label>
        <input
          id="fullName"
          name="fullName"
          type="text"
          value={formData.fullName}
          onChange={handleChange}
          placeholder="e.g. David Clarke"
          className={`w-full px-3.5 py-2.5 rounded-xl border text-sm transition-all focus:outline-none ${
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

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {/* Email */}
        <div className="space-y-1">
          <label htmlFor="email" className="block text-xs font-semibold text-slate-800">
            Email Address <span className="text-red-500">*</span>
          </label>
          <input
            id="email"
            name="email"
            type="email"
            value={formData.email}
            onChange={handleChange}
            placeholder="david@example.com"
            className={`w-full px-3.5 py-2.5 rounded-xl border text-sm transition-all focus:outline-none ${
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

        {/* Phone */}
        <div className="space-y-1">
          <label htmlFor="phone" className="block text-xs font-semibold text-slate-800">
            Phone Number (Optional)
          </label>
          <input
            id="phone"
            name="phone"
            type="tel"
            value={formData.phone}
            onChange={handleChange}
            placeholder="07123 456789"
            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:border-[#102B4E] focus:ring-2 focus:ring-blue-100"
          />
        </div>
      </div>

      {/* Subject */}
      <div className="space-y-1">
        <label htmlFor="subject" className="block text-xs font-semibold text-slate-800">
          Subject <span className="text-red-500">*</span>
        </label>
        <input
          id="subject"
          name="subject"
          type="text"
          value={formData.subject}
          onChange={handleChange}
          placeholder="e.g. Enquiry about regular domestic cleaning"
          className={`w-full px-3.5 py-2.5 rounded-xl border text-sm transition-all focus:outline-none ${
            errors.subject
              ? "border-red-400 bg-red-50/30 focus:ring-2 focus:ring-red-400"
              : "border-slate-300 focus:border-[#102B4E] focus:ring-2 focus:ring-blue-100"
          }`}
        />
        {errors.subject && (
          <p className="text-red-600 text-xs mt-1 flex items-center gap-1">
            <AlertCircle className="w-3.5 h-3.5" /> {errors.subject}
          </p>
        )}
      </div>

      {/* Message */}
      <div className="space-y-1">
        <label htmlFor="message" className="block text-xs font-semibold text-slate-800">
          Message <span className="text-red-500">*</span>
        </label>
        <textarea
          id="message"
          name="message"
          rows={4}
          value={formData.message}
          onChange={handleChange}
          placeholder="How can we help you? Tell us about your property or questions."
          className={`w-full px-3.5 py-2.5 rounded-xl border text-sm transition-all focus:outline-none ${
            errors.message
              ? "border-red-400 bg-red-50/30 focus:ring-2 focus:ring-red-400"
              : "border-slate-300 focus:border-[#102B4E] focus:ring-2 focus:ring-blue-100"
          }`}
        />
        {errors.message && (
          <p className="text-red-600 text-xs mt-1 flex items-center gap-1">
            <AlertCircle className="w-3.5 h-3.5" /> {errors.message}
          </p>
        )}
      </div>

      {/* Privacy Consent */}
      <div className="space-y-1 pt-1">
        <div className="flex items-start gap-2.5">
          <input
            id="privacyConsentContact"
            name="privacyConsent"
            type="checkbox"
            checked={Boolean(formData.privacyConsent)}
            onChange={handleChange}
            className="mt-1 h-4 w-4 rounded border-slate-300 text-[#102B4E] focus:ring-[#102B4E]"
          />
          <label htmlFor="privacyConsentContact" className="text-xs text-slate-600">
            I agree that Exclusive Cleaning Solutions may process my information to reply to this message per the{" "}
            <Link href="/privacy" className="text-[#102B4E] underline font-medium hover:text-[#28ABE3]">
              Privacy Policy
            </Link>. <span className="text-red-500">*</span>
          </label>
        </div>
        {errors.privacyConsent && (
          <p className="text-red-600 text-xs flex items-center gap-1 pl-6">
            <AlertCircle className="w-3.5 h-3.5" /> {errors.privacyConsent}
          </p>
        )}
      </div>

      {/* Submit Button */}
      <button
        type="submit"
        disabled={isSubmitting}
        className="w-full flex items-center justify-center gap-2 py-3.5 px-6 rounded-xl font-bold text-white bg-[#102B4E] hover:bg-[#0B203B] shadow-md transition-all active:scale-[0.99] disabled:opacity-60 text-sm"
      >
        {isSubmitting ? (
          <>
            <Loader2 className="w-4 h-4 animate-spin text-[#28ABE3]" />
            <span>Sending Message...</span>
          </>
        ) : (
          <>
            <span>Send Message</span>
            <Send className="w-4 h-4 text-[#28ABE3]" />
          </>
        )}
      </button>

      <div className="text-center text-[11px] text-slate-400 flex items-center justify-center gap-1">
        <ShieldCheck className="w-3 h-3 text-[#28ABE3]" />
        <span>Spam protected • Your contact data is never shared</span>
      </div>
    </form>
  );
}
