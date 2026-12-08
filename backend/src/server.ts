import cron from "node-cron";
import { createApp } from "./app";
import { query } from "./config/database";
import { env } from "./config/env";
import { startOutboxWorker } from "./services/emailOutboxService";
import { runZohoImapSync } from "./services/zohoSyncService";
import { hashPassword } from "./utils/crypto";
import { normalizeEmail } from "./utils/references";

async function ensureMainAdminSeeded(): Promise<void> {
  if (!env.MAIN_ADMIN_EMAIL || !env.MAIN_ADMIN_PASSWORD) return;
  try {
    const existing = await query(`SELECT id FROM public.administrators WHERE is_main_admin = TRUE LIMIT 1`);
    if (existing.rows.length > 0) return;

    const email = normalizeEmail(env.MAIN_ADMIN_EMAIL);
    const passwordHash = await hashPassword(env.MAIN_ADMIN_PASSWORD);

    await query(
      `INSERT INTO public.administrators (full_name, email, password_hash, role_name, is_main_admin, is_active)
       VALUES ($1, $2, $3, 'Main Administrator', TRUE, TRUE)
       ON CONFLICT (email) DO NOTHING`,
      [env.MAIN_ADMIN_NAME, email, passwordHash]
    );
    console.log(`[Bootstrap] Seeded Main Administrator account: ${email}`);
  } catch (error) {
    console.warn("[Bootstrap] Main Administrator seed skipped:", error instanceof Error ? error.message : error);
  }
}

async function start() {
  const app = createApp();

  await ensureMainAdminSeeded();

  startOutboxWorker();

  if (env.ZOHO_IMAP_ENABLED) {
    let zohoSyncInFlight = false;
    cron.schedule(env.ZOHO_SYNC_CRON, () => {
      if (zohoSyncInFlight) return;
      zohoSyncInFlight = true;
      runZohoImapSync()
        .catch((err) => {
          console.error("[Cron] Zoho IMAP sync error:", err);
        })
        .finally(() => {
          zohoSyncInFlight = false;
        });
    });
    console.log(`[Cron] Zoho Mail IMAP synchronization scheduled (${env.ZOHO_SYNC_CRON})`);
  }

  app.listen(env.PORT, () => {
    console.log(`[Exclusive Cleaning Backend] Listening on port ${env.PORT} (${env.NODE_ENV})`);
  });
}

start().catch((err) => {
  console.error("[Startup Fatal]", err);
  process.exit(1);
});
