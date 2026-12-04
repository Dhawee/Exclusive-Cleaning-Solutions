import crypto from "crypto";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { env } from "../config/env";

const BCRYPT_ROUNDS = 12;

export async function hashPassword(plainPassword: string): Promise<string> {
  return bcrypt.hash(plainPassword, BCRYPT_ROUNDS);
}

export async function verifyPassword(plainPassword: string, passwordHash: string): Promise<boolean> {
  return bcrypt.compare(plainPassword, passwordHash);
}

export function generateNumericOtp(digits = 6): string {
  const max = Math.pow(10, digits);
  const min = Math.pow(10, digits - 1);
  const num = crypto.randomInt(min, max);
  return String(num);
}

export function hashOtp(otp: string, adminId: string): string {
  return crypto
    .createHmac("sha256", env.OTP_HMAC_SECRET)
    .update(`${adminId}:${otp.trim()}`)
    .digest("hex");
}

export function verifyOtpHash(otp: string, adminId: string, expectedHash: string): boolean {
  const computed = hashOtp(otp, adminId);
  const bufA = Buffer.from(computed, "hex");
  const bufB = Buffer.from(expectedHash, "hex");
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function generateOpaqueToken(bytes = 32): string {
  return crypto.randomBytes(bytes).toString("hex");
}

export function hashToken(token: string): string {
  return crypto.createHash("sha256").update(token).digest("hex");
}

export interface AdminJwtPayload {
  sub: string;
  sid: string;
  tv: number;
  type: "session" | "sse";
}

export function signSessionJwt(payload: Omit<AdminJwtPayload, "type">, expiresInHours = env.ADMIN_SESSION_TTL_HOURS): string {
  return jwt.sign({ ...payload, type: "session" }, env.JWT_SECRET, {
    expiresIn: `${expiresInHours}h`,
  });
}

export function signSseJwt(payload: Omit<AdminJwtPayload, "type">): string {
  return jwt.sign({ ...payload, type: "sse" }, env.JWT_SECRET, {
    expiresIn: "120s",
  });
}

export function verifyAdminJwt(token: string): AdminJwtPayload {
  const decoded = jwt.verify(token, env.JWT_SECRET);
  if (typeof decoded === "string" || !decoded.sub || !decoded.sid) {
    throw new Error("Invalid token payload");
  }
  return decoded as AdminJwtPayload;
}
