import assert from "node:assert/strict";
import test from "node:test";
import { Request, Response } from "express";
import { ALL_PERMISSION_KEYS, isValidPermissionKey, ROLE_TEMPLATES } from "../src/config/permissions";
import { requireMainAdmin, requirePermission } from "../src/middleware/requirePermission";
import { generateCsvBuffer, generatePdfBuffer, generateXlsxBuffer } from "../src/services/exportService";
import {
  generateNumericOtp,
  hashOtp,
  hashPassword,
  signSessionJwt,
  signSseJwt,
  verifyAdminJwt,
  verifyOtpHash,
  verifyPassword,
} from "../src/utils/crypto";
import { formatSerialReference, normalizeEmail, normalizePhone } from "../src/utils/references";
import {
  otpResetSchema,
  publicBookingSchema,
  publicContactSchema,
  publicQuoteSchema,
} from "../src/utils/validation";

test("Password hashing and verification", async () => {
  const hash = await hashPassword("StrongPass123!");
  assert.notEqual(hash, "StrongPass123!");
  assert.equal(await verifyPassword("StrongPass123!", hash), true);
  assert.equal(await verifyPassword("WrongPass123!", hash), false);
});

test("OTP generation, HMAC hashing, and timing-safe verification", () => {
  const adminId = "11111111-1111-1111-1111-111111111111";
  const otp = generateNumericOtp(6);
  assert.match(otp, /^\d{6}$/);

  const hashed = hashOtp(otp, adminId);
  assert.notEqual(hashed, otp);
  assert.equal(verifyOtpHash(otp, adminId, hashed), true);
  assert.equal(verifyOtpHash("000000", adminId, hashed), false);
  assert.equal(verifyOtpHash(otp, "22222222-2222-2222-2222-222222222222", hashed), false);
});

test("JWT session & SSE token signing and verification", () => {
  const token = signSessionJwt({ sub: "admin-1", sid: "sess-1", tv: 3 });
  const decoded = verifyAdminJwt(token);
  assert.equal(decoded.sub, "admin-1");
  assert.equal(decoded.sid, "sess-1");
  assert.equal(decoded.tv, 3);
  assert.equal(decoded.type, "session");

  const sseToken = signSseJwt({ sub: "admin-1", sid: "sess-1", tv: 3 });
  const decodedSse = verifyAdminJwt(sseToken);
  assert.equal(decodedSse.type, "sse");
});

test("RBAC permission catalog and role templates", () => {
  assert.ok(ALL_PERMISSION_KEYS.length >= 35);
  assert.equal(isValidPermissionKey("quotes.respond"), true);
  assert.equal(isValidPermissionKey("nonexistent.perm"), false);

  for (const perms of Object.values(ROLE_TEMPLATES)) {
    for (const p of perms) {
      assert.equal(isValidPermissionKey(p), true, `Invalid template permission: ${p}`);
    }
  }
});

test("RBAC middleware enforces permissions and Main Admin protection", async () => {
  const makeRes = () => {
    let statusCode = 200;
    let body: unknown = null;
    const res = {
      status(code: number) {
        statusCode = code;
        return this;
      },
      json(payload: unknown) {
        body = payload;
        return this;
      },
    } as unknown as Response;
    return { res, getStatus: () => statusCode, getBody: () => body };
  };

  // Denied when permission is missing
  const { res: deniedRes, getStatus: deniedStatus } = makeRes();
  let nextCalled = false;
  await requirePermission("estimator.edit")(
    {
      admin: {
        id: "a1",
        fullName: "Staff",
        email: "staff@test.uk",
        phone: null,
        roleName: "Support",
        isMainAdmin: false,
        isActive: true,
        tokenVersion: 1,
        sessionId: "s1",
        permissions: new Set(["quotes.view"]),
      },
      method: "PUT",
      originalUrl: "/api/admin/estimator",
      get: () => "test",
    } as unknown as Request,
    deniedRes,
    () => {
      nextCalled = true;
    }
  );
  assert.equal(nextCalled, false);
  assert.equal(deniedStatus(), 403);

  // Allowed when Main Admin
  const { res: mainRes } = makeRes();
  let mainNext = false;
  requireMainAdmin(
    {
      admin: {
        id: "m1",
        fullName: "Main",
        email: "main@test.uk",
        phone: null,
        roleName: "Main Administrator",
        isMainAdmin: true,
        isActive: true,
        tokenVersion: 1,
        sessionId: "s2",
        permissions: new Set(),
      },
    } as unknown as Request,
    mainRes,
    () => {
      mainNext = true;
    }
  );
  assert.equal(mainNext, true);
});

test("Export generators produce valid CSV, XLSX, and PDF buffers", async () => {
  const cols = [
    { key: "ref", header: "Reference", width: 16 },
    { key: "name", header: "Customer", width: 24 },
  ];
  const rows = [{ ref: "ECS-1001", name: 'Sarah, "Bristol"' }];

  const csv = generateCsvBuffer(cols, rows).toString("utf8");
  assert.ok(csv.includes("Reference,Customer"));
  assert.ok(csv.includes('"Sarah, ""Bristol"""'));

  const xlsx = await generateXlsxBuffer("Quotes", cols, rows);
  assert.ok(xlsx.length > 500);
  // XLSX files are ZIP archives starting with PK
  assert.equal(xlsx.subarray(0, 2).toString("utf8"), "PK");

  const pdf = await generatePdfBuffer({
    title: "Test Report",
    subtitle: "Unit Test",
    columns: cols,
    rows,
    isIndividual: true,
  });
  assert.ok(pdf.length > 500);
  assert.equal(pdf.subarray(0, 4).toString("utf8"), "%PDF");
});

test("Validation & normalization helpers", () => {
  assert.equal(formatSerialReference("ECS-REQ", 2026, 1), "ECS-REQ-2026-000001");
  assert.equal(formatSerialReference("ECS-BK", 2026, 42), "ECS-BK-2026-000042");
  assert.equal(normalizeEmail("  ContactUs@ExclusiveCleaningSolutions.co.uk "), "contactus@exclusivecleaningsolutions.co.uk");
  assert.equal(normalizePhone("07848 116898"), "+447848116898");

  assert.equal(
    publicQuoteSchema.safeParse({
      fullName: "Sarah Jenkins",
      email: "sarah@example.com",
      phone: "07123456789",
      serviceType: "Residential Cleaning",
      postcode: "BS16 1GE",
      privacyConsent: true,
    }).success,
    true
  );

  assert.equal(
    publicContactSchema.safeParse({
      fullName: "David Clarke",
      email: "david@example.com",
      subject: "Cleaning Question",
      message: "Hello, I would like to ask about weekly domestic cleaning.",
      privacyConsent: true,
    }).success,
    true
  );

  assert.equal(
    publicBookingSchema.safeParse({
      fullName: "Jane Doe",
      email: "jane@example.com",
      phone: "+447123456789",
      serviceType: "Deep Cleaning",
      postcode: "BS8 1AB",
      scheduledDate: "2026-12-10",
      startTime: "09:00",
      endTime: "11:00",
      privacyConsent: true,
    }).success,
    true
  );

  assert.equal(
    otpResetSchema.safeParse({
      email: "admin@example.com",
      otp: "123456",
      newPassword: "weak",
    }).success,
    false
  );
});
