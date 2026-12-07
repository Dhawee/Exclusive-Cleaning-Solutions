import { query } from "../config/database";
import { env } from "../config/env";
import { hashPassword } from "../utils/crypto";
import { normalizeEmail } from "../utils/references";

async function main() {
  if (!env.MAIN_ADMIN_EMAIL || !env.MAIN_ADMIN_PASSWORD) {
    console.error("Please set MAIN_ADMIN_EMAIL and MAIN_ADMIN_PASSWORD in backend/.env");
    process.exit(1);
  }

  const email = normalizeEmail(env.MAIN_ADMIN_EMAIL);
  const passwordHash = await hashPassword(env.MAIN_ADMIN_PASSWORD);

  const res = await query<{ id: string; email: string }>(
    `INSERT INTO public.administrators (full_name, email, password_hash, role_name, is_main_admin, is_active)
     VALUES ($1, $2, $3, 'Main Administrator', TRUE, TRUE)
     ON CONFLICT (email) DO UPDATE SET
       is_main_admin = TRUE,
       is_active = TRUE,
       password_hash = COALESCE(public.administrators.password_hash, EXCLUDED.password_hash)
     RETURNING id, email`,
    [env.MAIN_ADMIN_NAME, email, passwordHash]
  );

  console.log("Main Administrator ready:", res.rows[0]);
  process.exit(0);
}

main().catch((err) => {
  console.error("Failed to seed Main Administrator:", err);
  process.exit(1);
});
