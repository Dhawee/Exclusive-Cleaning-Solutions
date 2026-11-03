import { z } from "zod";

export const quoteFormSchema = z.object({
  fullName: z
    .string()
    .min(2, { message: "Please enter your full name." })
    .max(100, { message: "Name is too long." }),
  email: z
    .string()
    .email({ message: "Please enter a valid email address." }),
  phone: z
    .string()
    .min(7, { message: "Please enter a valid phone number so we can reach you." })
    .max(25, { message: "Phone number is too long." }),
  serviceType: z
    .string()
    .min(1, { message: "Please select a service type." }),
  propertyType: z.string().optional(),
  postcode: z
    .string()
    .min(2, { message: "Please enter your property postcode (e.g. BS16 1GE)." })
    .max(12, { message: "Postcode is too long." }),
  preferredDate: z.string().optional(),
  frequency: z.string().optional(),
  propertySize: z.string().optional(),
  additionalDetails: z.string().max(1500, { message: "Additional details cannot exceed 1500 characters." }).optional(),
  privacyConsent: z.boolean().refine((val) => val === true, {
    message: "You must accept our privacy policy to submit a quote enquiry."
  }),
  marketingConsent: z.boolean().optional()
});

export type QuoteFormData = z.infer<typeof quoteFormSchema>;

export const contactFormSchema = z.object({
  fullName: z
    .string()
    .min(2, { message: "Please enter your full name." })
    .max(100, { message: "Name is too long." }),
  email: z
    .string()
    .email({ message: "Please enter a valid email address." }),
  phone: z.string().max(25, { message: "Phone number is too long." }).optional(),
  subject: z
    .string()
    .min(3, { message: "Please enter a subject." })
    .max(120, { message: "Subject is too long." }),
  message: z
    .string()
    .min(10, { message: "Message must be at least 10 characters long." })
    .max(2000, { message: "Message cannot exceed 2000 characters." }),
  privacyConsent: z.boolean().refine((val) => val === true, {
    message: "You must accept our privacy policy to submit a contact message."
  })
});

export type ContactFormData = z.infer<typeof contactFormSchema>;
