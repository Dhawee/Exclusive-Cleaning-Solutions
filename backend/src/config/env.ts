import dotenv from "dotenv";
import path from "path";
import { z } from "zod";

dotenv.config({ path: path.resolve(process.cwd(), ".env") });

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().positive().default(4000),
  PUBLIC_BACKEND_URL: z.string().default("http://localhost:4000"),
  FRONTEND_URL: z
    .string()
    .default(
      "https://www.exclusivecleaningsolutions.co.uk,https://exclusivecleaningsolutions.co.uk,https://exclusive-cleaning-solutions.onrender.com,http://localhost:3000"
    ),
  CORS_ALLOW_VERCEL_PREVIEWS: z
    .string()
    .default("true")
    .transform((v) => v === "true"),

  // Supabase / PostgreSQL
  DATABASE_URL: z.string().optional(),
  DATABASE_SSL: z
    .string()
    .default("true")
    .transform((v) => v !== "false"),
  SUPABASE_URL: z.string().optional(),
  SUPABASE_SERVICE_ROLE_KEY: z.string().optional(),

  // Security & Auth
  JWT_SECRET: z.string().min(16).default("dev-only-jwt-secret-change-in-production-32bytes"),
  OTP_HMAC_SECRET: z.string().min(16).default("dev-only-otp-secret-change-in-production-32bytes"),
  ADMIN_SESSION_TTL_HOURS: z.coerce.number().positive().default(12),
  OTP_EXPIRY_MINUTES: z.coerce.number().int().min(1).max(60).default(10),
  OTP_MAX_ATTEMPTS: z.coerce.number().int().min(1).max(10).default(5),
  OTP_REQUEST_COOLDOWN_SECONDS: z.coerce.number().int().min(10).max(600).default(60),

  // Seed Main Admin
  MAIN_ADMIN_NAME: z.string().default("Main Administrator"),
  MAIN_ADMIN_EMAIL: z.string().email().optional(),
  MAIN_ADMIN_PASSWORD: z.string().optional(),

  // Resend
  RESEND_API_KEY: z.string().optional(),
  RESEND_FROM_EMAIL: z
    .string()
    .default("Exclusive Cleaning Solutions <contactus@exclusivecleaningsolutions.co.uk>"),
  RESEND_REPLY_TO_EMAIL: z.string().default("contactus@exclusivecleaningsolutions.co.uk"),
  RESEND_WEBHOOK_SECRET: z.string().optional(),
  BUSINESS_EMAIL: z.string().email().default("contactus@exclusivecleaningsolutions.co.uk"),

  // Zoho Mail IMAP Sync
  ZOHO_IMAP_ENABLED: z
    .string()
    .default("false")
    .transform((v) => v === "true"),
  ZOHO_IMAP_HOST: z.string().default("imappro.zoho.com"),
  ZOHO_IMAP_PORT: z.coerce.number().int().default(993),
  ZOHO_IMAP_USER: z.string().optional(),
  ZOHO_IMAP_PASSWORD: z.string().optional(),
  ZOHO_IMAP_INBOX_FOLDER: z.string().default("INBOX"),
  ZOHO_IMAP_SENT_FOLDER: z.string().default("Sent"),
  ZOHO_SYNC_CRON: z.string().default("*/1 * * * *"),

  // WhatsApp
  WHATSAPP_PROVIDER: z.enum(["meta", "twilio"]).default("meta"),
  META_WHATSAPP_ACCESS_TOKEN: z.string().optional(),
  META_WHATSAPP_PHONE_NUMBER_ID: z.string().optional(),
  META_WHATSAPP_BUSINESS_ACCOUNT_ID: z.string().optional(),
  META_WHATSAPP_VERIFY_TOKEN: z.string().optional(),
  META_APP_SECRET: z.string().optional(),
  TWILIO_WHATSAPP_FROM: z.string().optional(),

  // Twilio Voice
  TWILIO_ACCOUNT_SID: z.string().optional(),
  TWILIO_AUTH_TOKEN: z.string().optional(),
  TWILIO_API_KEY_SID: z.string().optional(),
  TWILIO_API_KEY_SECRET: z.string().optional(),
  TWILIO_TWIML_APP_SID: z.string().optional(),
  TWILIO_VOICE_CALLER_ID: z.string().default("+447848116898"),
  TWILIO_CLIENT_IDENTITY: z.string().default("ecs_admin_console"),
  TWILIO_RECORD_CALLS: z
    .string()
    .default("false")
    .transform((v) => v === "true"),
  TWILIO_VALIDATE_WEBHOOKS: z
    .string()
    .default("true")
    .transform((v) => v !== "false"),
});

const parsed = envSchema.safeParse(process.env);
if (!parsed.success) {
  console.error("Invalid backend environment configuration:", parsed.error.flatten().fieldErrors);
  throw new Error("Invalid backend environment variables");
}

export const env = parsed.data;

const CANONICAL_PRODUCTION_ORIGINS = [
  "https://www.exclusivecleaningsolutions.co.uk",
  "https://exclusivecleaningsolutions.co.uk",
];

export function getAllowedOrigins(): string[] {
  const configured = env.FRONTEND_URL.split(",")
    .map((origin) => origin.trim().replace(/\/+$/, ""))
    .filter(Boolean);
  return Array.from(new Set([...configured, ...CANONICAL_PRODUCTION_ORIGINS]));
}
