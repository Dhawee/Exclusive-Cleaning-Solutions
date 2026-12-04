import { Pool, PoolClient, QueryResult, QueryResultRow } from "pg";
import { createClient, SupabaseClient } from "@supabase/supabase-js";
import { env } from "./env";

let pool: Pool | null = null;
let supabaseClient: SupabaseClient | null = null;

function isTransientConnectionError(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const code = (err as { code?: string }).code;
  const msg = (err as { message?: string }).message || "";
  return (
    code === "ECONNRESET" ||
    code === "EPIPE" ||
    code === "ETIMEDOUT" ||
    code === "57P01" ||
    msg.includes("Connection terminated") ||
    msg.includes("ECONNRESET")
  );
}

export function getPool(): Pool {
  if (!pool) {
    if (!env.DATABASE_URL) {
      throw new Error("DATABASE_URL is not configured. Please set it in backend/.env");
    }
    pool = new Pool({
      connectionString: env.DATABASE_URL,
      ssl: env.DATABASE_SSL ? { rejectUnauthorized: false } : false,
      max: 15,
      idleTimeoutMillis: 10000,
      connectionTimeoutMillis: 20000,
      keepAlive: true,
      keepAliveInitialDelayMillis: 10000,
    });
    pool.on("error", (err) => {
      console.error("[Database] Unexpected PostgreSQL pool error:", err.message);
    });
    pool.on("connect", (client) => {
      client.on("error", (err) => {
        console.error("[Database] PostgreSQL client connection error:", err.message);
      });
    });
  }
  return pool;
}

export function setTestPool(customPool: Pool | null): void {
  pool = customPool;
}

export function getSupabaseClient(): SupabaseClient | null {
  if (supabaseClient) return supabaseClient;
  if (env.SUPABASE_URL && env.SUPABASE_SERVICE_ROLE_KEY) {
    supabaseClient = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }
  return supabaseClient;
}

export async function query<T extends QueryResultRow = QueryResultRow>(
  text: string,
  params?: unknown[]
): Promise<QueryResult<T>> {
  try {
    return await getPool().query<T>(text, params);
  } catch (err) {
    if (isTransientConnectionError(err)) {
      console.warn("[Database] Transient connection reset; retrying query on fresh pooled connection...");
      return await getPool().query<T>(text, params);
    }
    throw err;
  }
}

export async function withTransaction<T>(fn: (client: PoolClient) => Promise<T>): Promise<T> {
  const client = await getPool().connect();
  const onClientError = (err: Error) => {
    console.error("[Database] Transaction client error:", err.message);
  };
  client.on("error", onClientError);
  let failed = false;
  try {
    await client.query("BEGIN");
    const result = await fn(client);
    await client.query("COMMIT");
    return result;
  } catch (err) {
    failed = true;
    await client.query("ROLLBACK").catch(() => {});
    throw err;
  } finally {
    client.removeListener("error", onClientError);
    client.release(failed);
  }
}

export async function checkDatabaseHealth(): Promise<{ ok: boolean; latencyMs: number; error?: string }> {
  const start = Date.now();
  try {
    await query("SELECT 1");
    return { ok: true, latencyMs: Date.now() - start };
  } catch (error) {
    return {
      ok: false,
      latencyMs: Date.now() - start,
      error: error instanceof Error ? error.message : "Database check failed",
    };
  }
}
