import assert from "node:assert/strict";
import crypto from "node:crypto";
import test from "node:test";
import type { Response } from "express";
import type { Pool, PoolClient, QueryResult } from "pg";
import { setTestPool } from "../src/config/database";
import { env } from "../src/config/env";
import { handleResendWebhook } from "../src/controllers/webhookController";
import { registerSseClient, unregisterSseClient } from "../src/services/notificationService";

function signResendPayload(secret: string, svixId: string, svixTs: string, rawJson: string): string {
  const secretBytes = Buffer.from(secret.replace(/^whsec_/, ""), "base64");
  const signedContent = `${svixId}.${svixTs}.${rawJson}`;
  const sig = crypto.createHmac("sha256", secretBytes).update(signedContent).digest("base64");
  return `v1,${sig}`;
}

function makeResendReq(params: {
  body: Record<string, unknown>;
  headers: Record<string, string>;
}) {
  const rawBody = Buffer.from(JSON.stringify(params.body), "utf8");
  return {
    body: params.body,
    rawBody,
    header(name: string) {
      return params.headers[name.toLowerCase()];
    },
  } as unknown as Parameters<typeof handleResendWebhook>[0];
}

function makeRes() {
  const state: { statusCode: number; body: Record<string, unknown> | null } = {
    statusCode: 200,
    body: null,
  };
  return {
    state,
    res: {
      status(code: number) {
        state.statusCode = code;
        return this;
      },
      json(payload: Record<string, unknown>) {
        state.body = payload;
        return this;
      },
    } as unknown as Parameters<typeof handleResendWebhook>[1],
  };
}

test("Inbound email webhook ingestion is transactional, recovers missing notifications, and avoids duplicate broadcasts", async () => {
  const origNodeEnv = env.NODE_ENV;
  const origSecret = env.RESEND_WEBHOOK_SECRET;

  const messages = new Map<string, { id: string; conversation_id: string; customer_id: string }>();
  const notifications: Array<{ id: string; dedupe_key: string | null }> = [];
  const processedWebhooks = new Set<string>();
  let failNextNotification = false;
  const activeLocks = new Map<string, Promise<void>>();

  const makeTxClient = () => {
    const heldReleases: Array<() => void> = [];
    const runQuery = async (sql: string, params: unknown[] = []): Promise<QueryResult> => {
      const text = sql.replace(/\s+/g, " ").trim();

      if (text.startsWith("BEGIN")) {
        return { rows: [], rowCount: 0, command: "", oid: 0, fields: [] };
      }
      if (text.startsWith("COMMIT") || text.startsWith("ROLLBACK")) {
        while (heldReleases.length > 0) {
          const rel = heldReleases.pop();
          rel?.();
        }
        return { rows: [], rowCount: 0, command: "", oid: 0, fields: [] };
      }
      if (text.includes("pg_advisory_xact_lock")) {
        const key = String(params[0] || "default");
        while (activeLocks.has(key)) {
          await activeLocks.get(key);
        }
        let release!: () => void;
        const p = new Promise<void>((resolve) => {
          release = resolve;
        });
        activeLocks.set(key, p);
        heldReleases.push(() => {
          if (activeLocks.get(key) === p) activeLocks.delete(key);
          release();
        });
        return { rows: [{ pg_advisory_xact_lock: "" }], rowCount: 1, command: "SELECT", oid: 0, fields: [] };
      }

      if (text.startsWith("SELECT svix_id FROM public.resend_webhook_events")) {
        const svixId = String(params[0]);
        return {
          rows: processedWebhooks.has(svixId) ? [{ svix_id: svixId }] : [],
          rowCount: processedWebhooks.has(svixId) ? 1 : 0,
          command: "SELECT",
          oid: 0,
          fields: [],
        };
      }

      if (text.startsWith("INSERT INTO public.resend_webhook_events")) {
        processedWebhooks.add(String(params[0]));
        return { rows: [], rowCount: 1, command: "INSERT", oid: 0, fields: [] };
      }

      if (text.startsWith("SELECT id, conversation_id, customer_id FROM public.messages")) {
        const msgId = String(params[0]);
        const found = messages.get(msgId);
        return {
          rows: found ? [found] : [],
          rowCount: found ? 1 : 0,
          command: "SELECT",
          oid: 0,
          fields: [],
        };
      }

      if (text.includes("FROM public.customers") || text.startsWith("INSERT INTO public.customers") || text.startsWith("UPDATE public.customers")) {
        return { rows: [{ id: "cust-1", full_name: "Alice", email: "alice@example.com" }], rowCount: 1, command: "SELECT", oid: 0, fields: [] };
      }

      if (text.includes("FROM public.conversations")) {
        return { rows: [{ id: "conv-1", quote_request_id: null }], rowCount: 1, command: "SELECT", oid: 0, fields: [] };
      }

      if (text.startsWith("INSERT INTO public.messages")) {
        const msgId = String(params[10]);
        if (messages.has(msgId)) {
          return { rows: [], rowCount: 0, command: "INSERT", oid: 0, fields: [] };
        }
        const row = { id: `msg-row-${messages.size + 1}`, conversation_id: String(params[0]), customer_id: String(params[1]) };
        messages.set(msgId, row);
        return { rows: [{ id: row.id }], rowCount: 1, command: "INSERT", oid: 0, fields: [] };
      }

      if (text.startsWith("INSERT INTO public.notifications")) {
        if (failNextNotification) {
          failNextNotification = false;
          throw new Error("Simulated notification insert failure");
        }
        const dedupeKey = params[7] ? String(params[7]) : null;
        if (dedupeKey && notifications.some((n) => n.dedupe_key === dedupeKey)) {
          return { rows: [], rowCount: 0, command: "INSERT", oid: 0, fields: [] };
        }
        const row = { id: `notif-${notifications.length + 1}`, dedupe_key: dedupeKey };
        notifications.push(row);
        return { rows: [row], rowCount: 1, command: "INSERT", oid: 0, fields: [] };
      }

      return { rows: [], rowCount: 0, command: "", oid: 0, fields: [] };
    };

    return {
      query: runQuery,
      release: () => { },
      on: () => { },
      off: () => { },
      removeListener: () => { },
    } as unknown as PoolClient;
  };

  setTestPool({
    query: (sql: string, params?: unknown[]) => makeTxClient().query(sql, params),
    connect: async () => makeTxClient(),
  } as unknown as Pool);

  const sseEvents: string[] = [];
  registerSseClient("test-sse-ok", "admin-1", {
    write(chunk: string) {
      sseEvents.push(chunk);
      return true;
    },
  } as unknown as Response);

  try {
    const secret = `whsec_${Buffer.from("test-resend-secret-32-bytes-key!!").toString("base64")}`;
    env.NODE_ENV = "production";
    env.RESEND_WEBHOOK_SECRET = secret;
    const nowTs = String(Math.floor(Date.now() / 1000));

    // 1. First inbound email -> 1 message, 1 notification, 2 SSE events (notification + message_synced)
    const payload1 = {
      type: "email.received",
      data: {
        email_id: "em_1",
        from: "Alice <alice@example.com>",
        to: ["contactus@exclusivecleaningsolutions.co.uk"],
        subject: "Question about deep clean",
        text: "Hello, can you quote?",
        headers: { "message-id": "<inbound-1@example.com>" },
      },
    };
    const sig1 = signResendPayload(secret, "svix_in_1", nowTs, JSON.stringify(payload1));
    const r1 = makeRes();
    await handleResendWebhook(
      makeResendReq({ body: payload1, headers: { "svix-id": "svix_in_1", "svix-timestamp": nowTs, "svix-signature": sig1 } }),
      r1.res,
      (e) => { if (e) throw e; }
    );
    assert.equal(r1.state.statusCode, 200);
    assert.equal(messages.size, 1);
    assert.equal(notifications.length, 1);
    assert.equal(sseEvents.length, 2);

    // 2. Duplicate svix_id -> no new message, no new notification, no SSE broadcast
    const rDup = makeRes();
    await handleResendWebhook(
      makeResendReq({ body: payload1, headers: { "svix-id": "svix_in_1", "svix-timestamp": nowTs, "svix-signature": sig1 } }),
      rDup.res,
      (e) => { if (e) throw e; }
    );
    assert.equal(rDup.state.body?.duplicate, true);
    assert.equal(messages.size, 1);
    assert.equal(notifications.length, 1);
    assert.equal(sseEvents.length, 2);

    // 3. Notification insert fails -> webhook NOT marked processed -> retry succeeds
    const payload2 = {
      type: "email.received",
      data: {
        email_id: "em_2",
        from: "Alice <alice@example.com>",
        to: ["contactus@exclusivecleaningsolutions.co.uk"],
        subject: "Follow up",
        text: "Second message",
        headers: { "message-id": "<inbound-2@example.com>" },
      },
    };
    const sig2 = signResendPayload(secret, "svix_in_2", nowTs, JSON.stringify(payload2));
    failNextNotification = true;
    let errCaught: unknown = null;
    await handleResendWebhook(
      makeResendReq({ body: payload2, headers: { "svix-id": "svix_in_2", "svix-timestamp": nowTs, "svix-signature": sig2 } }),
      makeRes().res,
      (e) => { errCaught = e; }
    );
    assert.ok(errCaught instanceof Error);
    assert.equal(processedWebhooks.has("svix_in_2"), false);

    // Retry succeeds cleanly
    const r2 = makeRes();
    await handleResendWebhook(
      makeResendReq({ body: payload2, headers: { "svix-id": "svix_in_2", "svix-timestamp": nowTs, "svix-signature": sig2 } }),
      r2.res,
      (e) => { if (e) throw e; }
    );
    assert.equal(r2.state.statusCode, 200);
    assert.equal(processedWebhooks.has("svix_in_2"), true);
    assert.equal(notifications.length, 2);

    // 4. Pre-persisted message with missing notification -> recovered on webhook delivery
    messages.set("<inbound-3@example.com>", { id: "msg-row-3", conversation_id: "conv-1", customer_id: "cust-1" });
    const payload3 = {
      type: "email.received",
      data: {
        email_id: "em_3",
        from: "Alice <alice@example.com>",
        to: ["contactus@exclusivecleaningsolutions.co.uk"],
        subject: "Pre-saved message",
        text: "Recover my notification",
        headers: { "message-id": "<inbound-3@example.com>" },
      },
    };
    const sig3 = signResendPayload(secret, "svix_in_3", nowTs, JSON.stringify(payload3));
    const r3 = makeRes();
    await handleResendWebhook(
      makeResendReq({ body: payload3, headers: { "svix-id": "svix_in_3", "svix-timestamp": nowTs, "svix-signature": sig3 } }),
      r3.res,
      (e) => { if (e) throw e; }
    );
    assert.equal(r3.state.statusCode, 200);
    assert.equal(notifications.length, 3);

    // Retry with a different svix_id for same message-id does NOT duplicate notification or broadcast
    const sig3b = signResendPayload(secret, "svix_in_3b", nowTs, JSON.stringify(payload3));
    const sseBefore = sseEvents.length;
    const r3b = makeRes();
    await handleResendWebhook(
      makeResendReq({ body: payload3, headers: { "svix-id": "svix_in_3b", "svix-timestamp": nowTs, "svix-signature": sig3b } }),
      r3b.res,
      (e) => { if (e) throw e; }
    );
    assert.equal(notifications.length, 3);
    assert.equal(sseEvents.length, sseBefore);

    // 5. SSE broadcast throwing error does not fail webhook or duplicate message/notification
    registerSseClient("test-sse-fail", "admin-2", {
      write() {
        throw new Error("Socket closed");
      },
    } as unknown as Response);
    const payload4 = {
      type: "email.received",
      data: {
        email_id: "em_4",
        from: "Alice <alice@example.com>",
        to: ["contactus@exclusivecleaningsolutions.co.uk"],
        subject: "SSE error resilience",
        text: "Should still commit",
        headers: { "message-id": "<inbound-4@example.com>" },
      },
    };
    const sig4 = signResendPayload(secret, "svix_in_4", nowTs, JSON.stringify(payload4));
    const r4 = makeRes();
    await handleResendWebhook(
      makeResendReq({ body: payload4, headers: { "svix-id": "svix_in_4", "svix-timestamp": nowTs, "svix-signature": sig4 } }),
      r4.res,
      (e) => { if (e) throw e; }
    );
    assert.equal(r4.state.statusCode, 200);
    assert.equal(notifications.length, 4);
    assert.equal(messages.size, 4);

    // 6. Concurrent deliveries with DIFFERENT svix_id values for the SAME external message-id
    const payload5 = {
      type: "email.received",
      data: {
        email_id: "em_5",
        from: "Alice <alice@example.com>",
        to: ["contactus@exclusivecleaningsolutions.co.uk"],
        subject: "Concurrent same message-id",
        text: "Only one message and notification",
        headers: { "message-id": "<inbound-5@example.com>" },
      },
    };
    const sig5a = signResendPayload(secret, "svix_in_5a", nowTs, JSON.stringify(payload5));
    const sig5b = signResendPayload(secret, "svix_in_5b", nowTs, JSON.stringify(payload5));
    const sseBefore5 = sseEvents.length;
    const r5a = makeRes();
    const r5b = makeRes();
    await Promise.all([
      handleResendWebhook(
        makeResendReq({ body: payload5, headers: { "svix-id": "svix_in_5a", "svix-timestamp": nowTs, "svix-signature": sig5a } }),
        r5a.res,
        (e) => { if (e) throw e; }
      ),
      handleResendWebhook(
        makeResendReq({ body: payload5, headers: { "svix-id": "svix_in_5b", "svix-timestamp": nowTs, "svix-signature": sig5b } }),
        r5b.res,
        (e) => { if (e) throw e; }
      ),
    ]);
    assert.equal(r5a.state.statusCode, 200);
    assert.equal(r5b.state.statusCode, 200);
    assert.equal(messages.size, 5);
    assert.equal(notifications.length, 5);
    assert.equal(sseEvents.length, sseBefore5 + 2);
  } finally {
    unregisterSseClient("test-sse-ok");
    unregisterSseClient("test-sse-fail");
    env.NODE_ENV = origNodeEnv;
    env.RESEND_WEBHOOK_SECRET = origSecret;
    setTestPool(null);
  }
});
