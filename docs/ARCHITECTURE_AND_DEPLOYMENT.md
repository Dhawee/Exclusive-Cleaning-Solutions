# Exclusive Cleaning Solutions — Architecture, Database, API & Deployment Guide

## 1. System Architecture

The application uses a decoupled three-tier architecture:

1. **Customer Frontend & Admin Portal (Vercel — Next.js 16 App Router)**
   - Public customer website (`/`, `/services`, `/about`, `/quote`, `/contact`, `/privacy`, `/cookies`) is preserved in `src/app/` and `src/components/`.
   - Isolated Administrator Portal (`/admin/**`) is organized in `src/admin/` (`components/`, `layouts/`, `pages/`, `styles/`, `types/`, `utils/`) with thin Next.js route wrappers in `src/app/admin/`.
   - Customer `QuoteEstimator`, `QuoteForm` (with live availability slots), and `ContactForm` communicate directly with the Render backend via `NEXT_PUBLIC_BACKEND_URL` (with `/api/quote` and `/api/contact` Next.js proxies as fallback).

2. **Independent Backend API & Communications Engine (Render — Node.js + Express + TypeScript)**
   - Located in `backend/`.
   - Handles all business logic, RBAC permission enforcement, OTP password recovery, Resend email delivery, Zoho Mail IMAP synchronization, WhatsApp Business messaging, Twilio Programmable Voice, concurrency-safe booking scheduling, real-time SSE notifications, and CSV/XLSX/PDF exports.

3. **Central Database (Supabase PostgreSQL)**
   - Schema and seed migrations live in `supabase/migrations/001_initial_schema.sql` and `supabase/migrations/002_seed_defaults.sql`.
   - Uses Row Level Security (RLS) enabled on all tables and `create_booking_atomic` PostgreSQL RPC with `pg_advisory_xact_lock` to prevent double bookings under concurrent requests.

---

## 2. Database Setup (Supabase)

1. Create a new Supabase project.
2. Open **SQL Editor** in Supabase and run:
   - `supabase/migrations/001_initial_schema.sql`
   - `supabase/migrations/002_seed_defaults.sql`
3. Copy your Supabase **Connection String** (Transaction or Session pooler `DATABASE_URL`), **Project URL** (`SUPABASE_URL`), and **Service Role Key** (`SUPABASE_SERVICE_ROLE_KEY`) into `backend/.env` / Render environment variables.
4. Seed the Main Administrator account:
   - Set `MAIN_ADMIN_EMAIL` (e.g. `contactus@exclusivecleaningsolutions.co.uk`) and `MAIN_ADMIN_PASSWORD` in Render env (or run `cd backend && npm run seed:admin`).
   - On first boot, `backend/src/server.ts` automatically creates the Main Administrator if none exists.

---

## 3. Third-Party Integrations Setup

### 3.1 Resend (Primary Email Service)
- Add and verify `exclusivecleaningsolutions.co.uk` in Resend (SPF + DKIM).
- Set `RESEND_API_KEY`, `RESEND_FROM_EMAIL`, `RESEND_REPLY_TO_EMAIL`, and `BUSINESS_EMAIL=contactus@exclusivecleaningsolutions.co.uk`.
- Optional Resend delivery/inbound webhook URL: `https://<your-backend>.onrender.com/api/webhooks/resend` (set `RESEND_WEBHOOK_SECRET`).

### 3.2 External Business Email Sync (Zoho Mail)
DNS MX records for `exclusivecleaningsolutions.co.uk` use **Zoho Mail** (`mx.zoho.com`).
To synchronize replies sent from Zoho Mail webmail/desktop/mobile apps into Supabase and the `/admin` Communication Centre:
1. Enable IMAP in Zoho Mail settings for `contactus@exclusivecleaningsolutions.co.uk`.
2. Generate a Zoho App-Specific Password (recommended if 2FA is enabled).
3. Configure in Render:
   - `ZOHO_IMAP_ENABLED=true`
   - `ZOHO_IMAP_HOST=imappro.zoho.com` (or `imap.zoho.eu` / `imap.zoho.com` depending on Zoho region)
   - `ZOHO_IMAP_PORT=993`
   - `ZOHO_IMAP_USER=contactus@exclusivecleaningsolutions.co.uk`
   - `ZOHO_IMAP_PASSWORD=<app-password>`
4. The backend polls `INBOX` and `Sent` via `node-cron` (`ZOHO_SYNC_CRON`) and also supports manual **Sync Zoho Mail** from `/admin/communications`. Duplicate messages are prevented via unique index `(channel, external_message_id)`.

### 3.3 WhatsApp Business (Meta Cloud API or Twilio)
Set `WHATSAPP_PROVIDER=meta` (recommended) or `WHATSAPP_PROVIDER=twilio`:
- **Meta WhatsApp Cloud API**:
  - Set `META_WHATSAPP_ACCESS_TOKEN`, `META_WHATSAPP_PHONE_NUMBER_ID`, `META_WHATSAPP_VERIFY_TOKEN`, `META_APP_SECRET`.
  - Webhook URL: `https://<your-backend>.onrender.com/api/webhooks/whatsapp/meta`
- **Twilio WhatsApp**:
  - Set `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_WHATSAPP_FROM=whatsapp:+44...`.
  - Webhook URL: `https://<your-backend>.onrender.com/api/webhooks/whatsapp/twilio`

### 3.4 Twilio Programmable Voice (Browser Calling)
1. Create a Twilio API Key (`TWILIO_API_KEY_SID`, `TWILIO_API_KEY_SECRET`).
2. Create a TwiML App (`TWILIO_TWIML_APP_SID`) with Voice Request URL:
   `https://<your-backend>.onrender.com/api/webhooks/twilio/voice-twiml`
3. Configure your Twilio Phone Number's incoming voice webhook to the same URL and set `TWILIO_VOICE_CALLER_ID`.

---

## 4. API Endpoint Summary

### Public Endpoints (`/api/public`)
- `GET /api/public/services` — Active cleaning services
- `GET /api/public/estimator` — Live ballpark estimator rules
- `GET /api/public/availability?from=YYYY-MM-DD&days=30` — Available dates & time slots
- `POST /api/public/quotes` — Submit quote enquiry (and optional direct slot booking)
- `POST /api/public/contact` — Submit direct website message
- `POST /api/public/bookings` — Schedule a cleaning appointment

### Admin Auth & OTP (`/api/admin/auth`)
- `POST /api/admin/auth/login`
- `POST /api/admin/auth/logout`
- `GET /api/admin/auth/me`
- `POST /api/admin/auth/sse-token`
- `POST /api/admin/auth/forgot-password/request-otp`
- `POST /api/admin/auth/forgot-password/verify-otp`
- `POST /api/admin/auth/forgot-password/reset-password`
- `POST /api/admin/auth/activate-account`

### Protected Admin Endpoints (`/api/admin/*`, RBAC-enforced)
- `GET /api/admin/events` (SSE real-time stream)
- `GET /api/admin/dashboard/stats`
- `GET|POST /api/admin/customers`, `GET|PATCH|DELETE /api/admin/customers/:id`
- `GET|POST /api/admin/quotes`, `GET|PATCH /api/admin/quotes/:id`, `PATCH /api/admin/quotes/:id/status`, `PATCH /api/admin/quotes/:id/assign`, `POST /api/admin/quotes/:id/respond`
- `GET|POST /api/admin/bookings`, `GET /api/admin/bookings/:id`, `POST /api/admin/bookings/:id/reschedule`, `PATCH /api/admin/bookings/:id/status`, `PATCH /api/admin/bookings/:id/assign`
- `GET /api/admin/communications/conversations`, `GET /api/admin/communications/conversations/:id`, `PATCH /api/admin/communications/conversations/:id/status`
- `POST /api/admin/communications/email/send`, `POST /api/admin/communications/email/sync`
- `POST /api/admin/communications/whatsapp/send`
- `GET|POST /api/admin/communications/calls`, `GET /api/admin/communications/calls/voice-token`, `PATCH /api/admin/communications/calls/:id`
- `GET /api/admin/availability`, `PUT /api/admin/availability/weekly`, `POST /api/admin/availability/overrides`, `DELETE /api/admin/availability/overrides/:id`
- `GET|PUT /api/admin/estimator`
- `GET|POST /api/admin/workflows/statuses`, `PATCH /api/admin/workflows/statuses/:id`, `POST /api/admin/workflows/notes`, `POST /api/admin/workflows/notes/:id/complete`
- `GET /api/admin/exports/:dataset?format=csv|xlsx|pdf`
- `GET|POST /api/admin/admins`, `PATCH /api/admin/admins/:id`, `POST /api/admin/admins/:id/resend-invite`, `GET /api/admin/admins/permissions-catalog`
- `GET /api/admin/audit-logs`
- `GET /api/admin/notifications`, `POST /api/admin/notifications/:id/read`, `POST /api/admin/notifications/read-all`

---

## 5. Deployment Steps

1. **Deploy Backend to Render**:
   - Create a Web Service pointing to this repo with Root Directory `backend` (or use `render.yaml`).
   - Build command: `npm install && npm run build`
   - Start command: `npm start`
   - Set all required environment variables from `backend/.env.example`.
2. **Deploy Frontend to Vercel**:
   - Connect the repository root to Vercel.
   - Set `NEXT_PUBLIC_BACKEND_URL` and `BACKEND_URL` to your Render backend URL (`https://<your-backend>.onrender.com`).
   - Add your Vercel production domain to `FRONTEND_URL` on Render so CORS allows requests from your Vercel site.
