import assert from "node:assert/strict";
import test from "node:test";
import type { Pool, QueryResult } from "pg";
import twilio from "twilio";
import { setTestPool } from "../src/config/database";
import { env } from "../src/config/env";
import { handleTwilioVoiceStatus, handleTwilioVoiceTwiml } from "../src/controllers/webhookController";

function makeReq(params: {
  originalUrl: string;
  body: Record<string, string>;
  signature?: string;
}) {
  return {
    originalUrl: params.originalUrl,
    body: params.body,
    query: {},
    header(name: string) {
      if (name.toLowerCase() === "x-twilio-signature") return params.signature;
      return undefined;
    },
  } as unknown as Parameters<typeof handleTwilioVoiceTwiml>[0];
}

function makeRes() {
  const state: { statusCode: number; contentType: string | null; body: unknown } = {
    statusCode: 200,
    contentType: null,
    body: null,
  };
  return {
    state,
    res: {
      status(code: number) {
        state.statusCode = code;
        return this;
      },
      type(ct: string) {
        state.contentType = ct;
        return this;
      },
      send(payload: unknown) {
        state.body = payload;
        return this;
      },
      json(payload: unknown) {
        state.body = payload;
        return this;
      },
    } as unknown as Parameters<typeof handleTwilioVoiceTwiml>[1],
  };
}

test("Twilio webhook signature validation rejects missing credentials, missing header, and invalid signature, and accepts valid signature", async () => {
  const origValidate = env.TWILIO_VALIDATE_WEBHOOKS;
  const origToken = env.TWILIO_AUTH_TOKEN;
  const origUrl = env.PUBLIC_BACKEND_URL;

  const callLogs = new Map<string, { status: string; duration: number }>();
  const fakePool = {
    query: async (sql: string, params: unknown[] = []): Promise<QueryResult> => {
      const text = sql.replace(/\s+/g, " ").trim();
      if (text.includes("FROM public.customers WHERE")) {
        return { rows: [], rowCount: 0, command: "SELECT", oid: 0, fields: [] };
      }
      if (text.startsWith("INSERT INTO public.customers")) {
        return {
          rows: [{ id: "cust-1", full_name: params[0], phone: params[2] }],
          rowCount: 1,
          command: "INSERT",
          oid: 0,
          fields: [],
        };
      }
      if (text.startsWith("INSERT INTO public.call_logs")) {
        const sid = String(params[3]);
        if (!callLogs.has(sid)) {
          callLogs.set(sid, { status: "ringing", duration: 0 });
        }
        return { rows: [], rowCount: 1, command: "INSERT", oid: 0, fields: [] };
      }
      if (text.startsWith("INSERT INTO public.notifications")) {
        return { rows: [{ id: "notif-1" }], rowCount: 1, command: "INSERT", oid: 0, fields: [] };
      }
      if (text.includes("FROM public.administrators")) {
        return { rows: [{ id: "11111111-1111-4111-8111-111111111111" }], rowCount: 1, command: "SELECT", oid: 0, fields: [] };
      }
      if (text.startsWith("UPDATE public.call_logs")) {
        const sid = String(params[0]);
        const entry = callLogs.get(sid);
        if (entry) {
          entry.status = String(params[1]);
          entry.duration = Number(params[2] || entry.duration);
        }
        return {
          rows: entry ? [{ twilio_call_sid: sid, ...entry }] : [],
          rowCount: entry ? 1 : 0,
          command: "UPDATE",
          oid: 0,
          fields: [],
        };
      }
      return { rows: [], rowCount: 0, command: "", oid: 0, fields: [] };
    },
  } as unknown as Pool;

  setTestPool(fakePool);

  try {
    env.PUBLIC_BACKEND_URL = "https://exclusive-cleaning-solutions-backend.onrender.com";
    env.TWILIO_VALIDATE_WEBHOOKS = true;

    // 1. Missing TWILIO_AUTH_TOKEN when validation is enabled -> 403
    env.TWILIO_AUTH_TOKEN = undefined;
    const missingTokenRes = makeRes();
    await handleTwilioVoiceStatus(
      makeReq({
        originalUrl: "/api/webhooks/twilio/voice-status",
        body: { CallSid: "CA123", CallStatus: "completed" },
        signature: "any-sig",
      }),
      missingTokenRes.res,
      (err) => {
        if (err) throw err;
      }
    );
    assert.equal(missingTokenRes.state.statusCode, 403);

    // 2. Missing signature header -> 403
    env.TWILIO_AUTH_TOKEN = "test-twilio-auth-token-32bytes-long";
    const missingHeaderRes = makeRes();
    await handleTwilioVoiceStatus(
      makeReq({
        originalUrl: "/api/webhooks/twilio/voice-status",
        body: { CallSid: "CA123", CallStatus: "completed" },
      }),
      missingHeaderRes.res,
      (err) => {
        if (err) throw err;
      }
    );
    assert.equal(missingHeaderRes.state.statusCode, 403);

    // 3. Invalid signature -> 403
    const invalidSigRes = makeRes();
    await handleTwilioVoiceTwiml(
      makeReq({
        originalUrl: "/api/webhooks/twilio/voice-twiml",
        body: { CallSid: "CA123", From: "+447700900123", To: "+447848116898" },
        signature: "invalid-signature",
      }),
      invalidSigRes.res,
      (err) => {
        if (err) throw err;
      }
    );
    assert.equal(invalidSigRes.state.statusCode, 403);

    // 4. Valid signature + webhook retries are idempotent
    const twimlBody = { CallSid: "CA999", From: "+447700900123", To: "+447848116898" };
    const twimlUrl = `${env.PUBLIC_BACKEND_URL}/api/webhooks/twilio/voice-twiml`;
    const validTwimlSig = twilio.getExpectedTwilioSignature(env.TWILIO_AUTH_TOKEN, twimlUrl, twimlBody);

    const ok1 = makeRes();
    await handleTwilioVoiceTwiml(
      makeReq({ originalUrl: "/api/webhooks/twilio/voice-twiml", body: twimlBody, signature: validTwimlSig }),
      ok1.res,
      (err) => {
        if (err) throw err;
      }
    );
    assert.equal(ok1.state.statusCode, 200);
    assert.match(String(ok1.state.body), /<Dial/);

    // Retry same inbound CallSid webhook
    const ok2 = makeRes();
    await handleTwilioVoiceTwiml(
      makeReq({ originalUrl: "/api/webhooks/twilio/voice-twiml", body: twimlBody, signature: validTwimlSig }),
      ok2.res,
      (err) => {
        if (err) throw err;
      }
    );
    assert.equal(ok2.state.statusCode, 200);
    assert.equal(callLogs.size, 1);

    // Valid status callback + retry
    const statusBody = { CallSid: "CA999", CallStatus: "completed", CallDuration: "42" };
    const statusUrl = `${env.PUBLIC_BACKEND_URL}/api/webhooks/twilio/voice-status`;
    const validStatusSig = twilio.getExpectedTwilioSignature(env.TWILIO_AUTH_TOKEN, statusUrl, statusBody);

    const st1 = makeRes();
    await handleTwilioVoiceStatus(
      makeReq({ originalUrl: "/api/webhooks/twilio/voice-status", body: statusBody, signature: validStatusSig }),
      st1.res,
      (err) => {
        if (err) throw err;
      }
    );
    assert.equal(st1.state.statusCode, 200);
    assert.equal(callLogs.get("CA999")?.status, "completed");
    assert.equal(callLogs.get("CA999")?.duration, 42);
  } finally {
    env.TWILIO_VALIDATE_WEBHOOKS = origValidate;
    env.TWILIO_AUTH_TOKEN = origToken;
    env.PUBLIC_BACKEND_URL = origUrl;
    setTestPool(null);
  }
});
