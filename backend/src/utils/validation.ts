import { z } from "zod";

export const publicQuoteSchema = z.object({
  fullName: z.string().trim().min(2, "Please enter your full name.").max(100),
  email: z.string().trim().email("Please enter a valid email address."),
  phone: z.string().trim().min(7, "Please enter a valid phone number.").max(25),
  serviceType: z.string().trim().min(1, "Please select a service type.").max(120),
  propertyType: z.string().trim().max(80).optional().or(z.literal("")),
  postcode: z.string().trim().min(2, "Please enter your property postcode.").max(16),
  preferredDate: z.string().trim().optional().or(z.literal("")),
  preferredTimeSlot: z.string().trim().max(40).optional().or(z.literal("")),
  frequency: z.string().trim().max(60).optional().or(z.literal("")),
  propertySize: z.string().trim().max(120).optional().or(z.literal("")),
  additionalDetails: z.string().trim().max(1500).optional().or(z.literal("")),
  privacyConsent: z.boolean().refine((val) => val === true, {
    message: "You must accept our privacy policy to submit a quote enquiry.",
  }),
  marketingConsent: z.boolean().optional().default(false),
  bookDirectly: z.boolean().optional().default(false),
  startTime: z.string().trim().max(20).optional(),
  endTime: z.string().trim().max(20).optional(),
  propertyAddress: z.string().trim().max(250).optional(),
  idempotencyKey: z.string().trim().min(16).max(128).optional(),
});

export const publicContactSchema = z.object({
  fullName: z.string().trim().min(2, "Please enter your full name.").max(100),
  email: z.string().trim().email("Please enter a valid email address."),
  phone: z.string().trim().max(25).optional().or(z.literal("")),
  subject: z.string().trim().min(3, "Please enter a subject.").max(120),
  message: z.string().trim().min(10, "Message must be at least 10 characters long.").max(2000),
  privacyConsent: z.boolean().refine((val) => val === true, {
    message: "You must accept our privacy policy to submit a contact message.",
  }),
});

export const publicBookingSchema = z.object({
  fullName: z.string().trim().min(2).max(100),
  email: z.string().trim().email(),
  phone: z.string().trim().min(7).max(25),
  serviceType: z.string().trim().min(1).max(120),
  propertyType: z.string().trim().max(80).optional(),
  propertyAddress: z.string().trim().max(250).optional(),
  postcode: z.string().trim().min(2).max(16),
  scheduledDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Invalid date format (YYYY-MM-DD)"),
  startTime: z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/, "Invalid start time (HH:MM)"),
  endTime: z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/, "Invalid end time (HH:MM)"),
  frequency: z.string().trim().max(60).optional(),
  customerNotes: z.string().trim().max(1500).optional(),
  privacyConsent: z.boolean().refine((v) => v === true, "Privacy consent is required"),
  marketingConsent: z.boolean().optional().default(false),
});

export const adminLoginSchema = z.object({
  email: z.string().trim().email("Valid email required"),
  password: z.string().min(1, "Password is required"),
});

export const otpRequestSchema = z.object({
  email: z.string().trim().email("Valid email required"),
});

export const otpVerifySchema = z.object({
  email: z.string().trim().email("Valid email required"),
  otp: z.string().trim().regex(/^\d{6}$/, "OTP must be a 6-digit code"),
});

export const otpResetSchema = z.object({
  email: z.string().trim().email("Valid email required"),
  otp: z.string().trim().regex(/^\d{6}$/, "OTP must be a 6-digit code"),
  newPassword: z
    .string()
    .min(10, "Password must be at least 10 characters long")
    .max(128)
    .regex(/[A-Z]/, "Password must contain at least one uppercase letter")
    .regex(/[a-z]/, "Password must contain at least one lowercase letter")
    .regex(/[0-9]/, "Password must contain at least one number"),
});

export const activateAdminAccountSchema = z.object({
  token: z.string().trim().min(20),
  password: z
    .string()
    .min(10, "Password must be at least 10 characters long")
    .max(128)
    .regex(/[A-Z]/, "Password must contain at least one uppercase letter")
    .regex(/[a-z]/, "Password must contain at least one lowercase letter")
    .regex(/[0-9]/, "Password must contain at least one number"),
});
