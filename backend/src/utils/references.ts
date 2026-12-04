import crypto from "crypto";
import { PoolClient } from "pg";
import { query } from "../config/database";

export function formatSerialReference(prefix: "ECS-REQ" | "ECS-BK", year: number, seq: number): string {
  return `${prefix}-${year}-${String(seq).padStart(6, "0")}`;
}

export async function allocateSerialReference(
  prefix: "ECS-REQ" | "ECS-BK",
  client?: PoolClient
): Promise<string> {
  const exec = client ? client.query.bind(client) : query;
  const res = await exec<{ ref: string }>(`SELECT public.next_ecs_reference($1) AS ref`, [prefix]);
  return res.rows[0].ref;
}

export function generateReferenceCode(prefix: "ECS" | "BK"): string {
  const tsPart = Date.now().toString().slice(-4);
  const randPart = crypto.randomInt(100, 999).toString();
  return `${prefix}-${tsPart}${randPart}`;
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function normalizePhone(phone: string): string {
  const trimmed = phone.trim();
  const stripped = trimmed.replace(/[\s()-]/g, "");
  if (stripped.startsWith("07") && stripped.length === 11) {
    return `+44${stripped.slice(1)}`;
  }
  if (stripped.startsWith("00")) {
    return `+${stripped.slice(2)}`;
  }
  return stripped;
}
