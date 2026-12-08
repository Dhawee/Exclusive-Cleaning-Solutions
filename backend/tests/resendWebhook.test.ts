import assert from "node:assert/strict";
import crypto from "node:crypto";
import test from "node:test";
import type { Pool, PoolClient, QueryResult } from "pg";
import { setTestPool } from "../src/config/database";
import { env } from "../src/config/env";
import { handleResendWebhook } from "../src/controllers/webhookController";

function signResendPayload(secret: string, svixId: string, svixTs: string, rawJson: string): string {
  const secretBytes = Buffer.from(secret.replace(/^whsec_/, ""), "base64");
  const signedContent = `${svixId}.${svixTs}.${rawJson}`;
  const sig = crypto.createHmac("sha256", secretBytes).update(signedContent).digest("base64");
  return `v1,${sig}`;
}

function makeResendReq(params: {
  body: Record<string, unknown>;
  headers?: Record<string, string | undefined>;
}) {
  const rawBody = Buffer.from(JSON.stringify(params.body), "utf8");
  const hdrs = params.headers || {};
  return {
    body: params.body,
    rawBody,
    header(name: string) {
      return hdrs[name.toLowerCase()];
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

test("Resend webhook replay protection, monotonic status transitions, concurrency, and failure recovery", async () => {
  const origNodeEnv = env.NODE_ENV;
  const origSecret = env.RESEND_WEBHOOK_SECRET;

  const messages = new Map<string, { delivery_status: string; error_message: string | null }>([
    ["<msg-1@exclusivecleaningsolutions.co.uk>", { delivery_status: "sent", error_message: null }],
    ["<msg-2@exclusivecleaningsolutions.co.uk>", { delivery_status: "sent", error_message: null }],
  ]);
  const outbox = new Map<string, { delivery_status: string; last_error: string | null }>([
    ["re_1", { delivery_status: "accepted", last_error: null }],
    ["re_2", { delivery_status: "pending", last_error: null }],
  ]);
  const processedEvents = new Map<string, { event_type: string; metadata: Record<string, unknown> }>();
  let failNextUpdate = false;
  let lockChain = Promise.resolve();

  const runQuery = async (sql: string, params: unknown[] = []): Promise<QueryResult> => {
    const text = sql.replace(/\s+/g, " ").trim();

    if (text.startsWith("BEGIN") || text.startsWith("COMMIT") || text.startsWith("ROLLBACK")) {
      return { rows: [], rowCount: 0, command: "", oid: 0, fields: [] };
    }

    if (text.includes("pg_advisory_xact_lock")) {
      const prev = lockChain;
      let release!: () => void;
      lockChain = new Promise<void>((resolve) => {
        release = resolve;
      });
      await prev;
      setImmediate(release);
      return { rows: [{ pg_advisory_xact_lock: "" }], rowCount: 1, command: "SELECT", oid: 0, fields: [] };
    }

    if (text.startsWith("SELECT svix_id FROM public.resend_webhook_events")) {
      const svixId = String(params[0]);
      return {
        rows: processedEvents.has(svixId) ? [{ svix_id: svixId }] : [],
        rowCount: processedEvents.has(svixId) ? 1 : 0,
        command: "SELECT",
        oid: 0,
        fields: [],
      };
    }

    if (text.startsWith("INSERT INTO public.resend_webhook_events")) {
      const svixId = String(params[0]);
      if (!processedEvents.has(svixId)) {
        processedEvents.set(svixId, {
          event_type: String(params[1]),
          metadata: JSON.parse(String(params[5] || "{}")),
        });
      }
      return { rows: [], rowCount: 1, command: "INSERT", oid: 0, fields: [] };
    }

    if (text.startsWith("UPDATE public.messages")) {
      if (failNextUpdate) {
        failNextUpdate = false;
        throw new Error("Simulated transient DB error");
      }
      const m = messages.get(String(params[0]));
      if (!m) return { rows: [], rowCount: 0, command: "UPDATE", oid: 0, fields: [] };

      if (text.includes("SET delivery_status = 'delivered'") && ["sent", "pending", "accepted", "delivery_delayed"].includes(m.delivery_status)) {
        m.delivery_status = "delivered";
      } else if (text.includes("SET delivery_status = 'delivery_delayed'") && ["sent", "pending", "accepted"].includes(m.delivery_status)) {
        m.delivery_status = "delivery_delayed";
        m.error_message = String(params[1]);
      } else if (text.includes("SET delivery_status = 'bounced'") && ["sent", "pending", "accepted", "delivery_delayed", "delivered"].includes(m.delivery_status)) {
        m.delivery_status = "bounced";
        m.error_message = String(params[1]);
      } else if (text.includes("SET delivery_status = 'complained'") && ["sent", "pending", "accepted", "delivery_delayed", "delivered", "bounced"].includes(m.delivery_status)) {
        m.delivery_status = "complained";
        m.error_message = String(params[1]);
      }
      return { rows: [], rowCount: 1, command: "UPDATE", oid: 0, fields: [] };
    }

    if (text.startsWith("UPDATE public.email_outbox")) {
      const o = outbox.get(String(params[0]));
      if (!o) return { rows: [], rowCount: 0, command: "UPDATE", oid: 0, fields: [] };

      if (text.includes("SET delivery_status = 'accepted'") && o.delivery_status === "pending") {
        o.delivery_status = "accepted";
      } else if (text.includes("SET delivery_status = 'delivery_delayed'") && ["pending", "accepted"].includes(o.delivery_status)) {
        o.delivery_status = "delivery_delayed";
        o.last_error = String(params[2]);
      } else if (text.includes("SET delivery_status = 'delivered'") && ["pending", "accepted", "delivery_delayed"].includes(o.delivery_status)) {
        o.delivery_status = "delivered";
      } else if (text.includes("SET delivery_status = 'bounced'") && ["pending", "accepted", "delivery_delayed", "delivered"].includes(o.delivery_status)) {
        o.delivery_status = "bounced";
        o.last_error = String(params[2]);
      } else if (text.includes("SET delivery_status = 'complained'") && ["pending", "accepted", "delivery_delayed", "delivered", "bounced"].includes(o.delivery_status)) {
        o.delivery_status = "complained";
        o.last_error = String(params[2]);
      }
      return { rows: [], rowCount: 1, command: "UPDATE", oid: 0, fields: [] };
    }

    return { rows: [], rowCount: 0, command: "", oid: 0, fields: [] };
  };

  const client = {
    query: runQuery,
    release: () => {},
    on: () => {},
    off: () => {},
    removeListener: () => {},
  } as unknown as PoolClient;

  setTestPool({ query: runQuery, connect: async () => client } as unknown as Pool);

  try {
    const secret = `whsec_${Buffer.from("test-resend-secret-32-bytes-key!!").toString("base64")}`;
    const nowTs = String(Math.floor(Date.now() / 1000));

    // 1. Missing RESEND_WEBHOOK_SECRET in production -> 503
    env.NODE_ENV = "production";
    env.RESEND_WEBHOOK_SECRET = undefined;
    const noSecretRes = makeRes();
    await handleResendWebhook(makeResendReq({ body: { type: "email.delivered" } }), noSecretRes.res, (e) => { if (e) throw e; });
    assert.equal(noSecretRes.state.statusCode, 503);

    // 2. Stale timestamp (>5 min old) -> 401
    env.RESEND_WEBHOOK_SECRET = secret;
    const staleTs = String(Math.floor(Date.now() / 1000) - 600);
    const stalePayload = { type: "email.delivered", data: { email_id: "re_1", headers: { "message-id": "<msg-1@exclusivecleaningsolutions.co.uk>" } } };
    const staleSig = signResendPayload(secret, "msg_stale", staleTs, JSON.stringify(stalePayload));
    const staleRes = makeRes();
    await handleResendWebhook(
      makeResendReq({ body: stalePayload, headers: { "svix-id": "msg_stale", "svix-timestamp": staleTs, "svix-signature": staleSig } }),
      staleRes.res,
      (e) => { if (e) throw e; }
    );
    assert.equal(staleRes.state.statusCode, 401);

    // 3. Invalid signature -> 401
    const invalidRes = makeRes();
    await handleResendWebhook(
      makeResendReq({ body: stalePayload, headers: { "svix-id": "msg_bad", "svix-timestamp": nowTs, "svix-signature": "v1,invalidSignature==" } }),
      invalidRes.res,
      (e) => { if (e) throw e; }
    );
    assert.equal(invalidRes.state.statusCode, 401);

    // 4. Valid delivered + duplicate svix-id + concurrent duplicate svix-id
    const sig1 = signResendPayload(secret, "msg_deliv_1", nowTs, JSON.stringify(stalePayload));
    const ok1 = makeRes();
    const ok2 = makeRes();
    await Promise.all([
      handleResendWebhook(makeResendReq({ body: stalePayload, headers: { "svix-id": "msg_deliv_1", "svix-timestamp": nowTs, "svix-signature": sig1 } }), ok1.res, (e) => { if (e) throw e; }),
      handleResendWebhook(makeResendReq({ body: stalePayload, headers: { "svix-id": "msg_deliv_1", "svix-timestamp": nowTs, "svix-signature": sig1 } }), ok2.res, (e) => { if (e) throw e; }),
    ]);
    assert.equal(ok1.state.statusCode, 200);
    assert.equal(ok2.state.statusCode, 200);
    assert.equal(Number(Boolean(ok1.state.body?.duplicate)) + Number(Boolean(ok2.state.body?.duplicate)), 1);
    assert.equal(outbox.get("re_1")?.delivery_status, "delivered");
    assert.equal(messages.get("<msg-1@exclusivecleaningsolutions.co.uk>")?.delivery_status, "delivered");

    // 5. Delivered followed by delayed -> must NOT regress
    const delayPayload = { type: "email.delivery_delayed", data: { email_id: "re_1", headers: { "message-id": "<msg-1@exclusivecleaningsolutions.co.uk>" } } };
    const delaySig = signResendPayload(secret, "msg_delay_1", nowTs, JSON.stringify(delayPayload));
    const delayRes = makeRes();
    await handleResendWebhook(
      makeResendReq({ body: delayPayload, headers: { "svix-id": "msg_delay_1", "svix-timestamp": nowTs, "svix-signature": delaySig } }),
      delayRes.res,
      (e) => { if (e) throw e; }
    );
    assert.equal(delayRes.state.statusCode, 200);
    assert.equal(outbox.get("re_1")?.delivery_status, "delivered");
    assert.equal(messages.get("<msg-1@exclusivecleaningsolutions.co.uk>")?.delivery_status, "delivered");

    // 6. Delivered followed by accepted (email.sent) -> must NOT regress
    const sentPayload = { type: "email.sent", data: { email_id: "re_1", headers: { "message-id": "<msg-1@exclusivecleaningsolutions.co.uk>" } } };
    const sentSig = signResendPayload(secret, "msg_sent_1", nowTs, JSON.stringify(sentPayload));
    const sentRes = makeRes();
    await handleResendWebhook(
      makeResendReq({ body: sentPayload, headers: { "svix-id": "msg_sent_1", "svix-timestamp": nowTs, "svix-signature": sentSig } }),
      sentRes.res,
      (e) => { if (e) throw e; }
    );
    assert.equal(sentRes.state.statusCode, 200);
    assert.equal(outbox.get("re_1")?.delivery_status, "delivered");

    // 7. Valid bounce (with PII fields in incoming payload stripped from stored metadata) and complaint events
    const bouncePayload = {
      type: "email.bounced",
      created_at: "2026-12-08T06:00:00Z",
      data: {
        email_id: "re_1",
        from: "Exclusive Cleaning Solutions <contactus@exclusivecleaningsolutions.co.uk>",
        to: ["customer@example.com"],
        subject: "Your Quote Request",
        text: "Private quote details",
        bounce: { type: "Permanent", subType: "Suppressed" },
        headers: { "message-id": "<msg-1@exclusivecleaningsolutions.co.uk>" },
      },
    };
    const bounceSig = signResendPayload(secret, "msg_bounce_1", nowTs, JSON.stringify(bouncePayload));
    const bounceRes = makeRes();
    await handleResendWebhook(
      makeResendReq({ body: bouncePayload, headers: { "svix-id": "msg_bounce_1", "svix-timestamp": nowTs, "svix-signature": bounceSig } }),
      bounceRes.res,
      (e) => { if (e) throw e; }
    );
    assert.equal(outbox.get("re_1")?.delivery_status, "bounced");
    const storedBounceMeta = processedEvents.get("msg_bounce_1")?.metadata;
    assert.equal(storedBounceMeta?.bounceType, "Permanent");
    assert.equal("from" in (storedBounceMeta || {}), false);
    assert.equal("to" in (storedBounceMeta || {}), false);
    assert.equal("subject" in (storedBounceMeta || {}), false);
    assert.equal("text" in (storedBounceMeta || {}), false);

    const compPayload = { type: "email.complained", data: { email_id: "re_1", headers: { "message-id": "<msg-1@exclusivecleaningsolutions.co.uk>" } } };
    const compSig = signResendPayload(secret, "msg_comp_1", nowTs, JSON.stringify(compPayload));
    const compRes = makeRes();
    await handleResendWebhook(
      makeResendReq({ body: compPayload, headers: { "svix-id": "msg_comp_1", "svix-timestamp": nowTs, "svix-signature": compSig } }),
      compRes.res,
      (e) => { if (e) throw e; }
    );
    assert.equal(outbox.get("re_1")?.delivery_status, "complained");

    // 8. Database failure during processing -> event NOT marked processed -> legitimate retry succeeds
    const retryPayload = { type: "email.delivered", data: { email_id: "re_2", headers: { "message-id": "<msg-2@exclusivecleaningsolutions.co.uk>" } } };
    const retrySig = signResendPayload(secret, "msg_retry_1", nowTs, JSON.stringify(retryPayload));
    failNextUpdate = true;
    let errCaught: unknown = null;
    await handleResendWebhook(
      makeResendReq({ body: retryPayload, headers: { "svix-id": "msg_retry_1", "svix-timestamp": nowTs, "svix-signature": retrySig } }),
      makeRes().res,
      (e) => { errCaught = e; }
    );
    assert.ok(errCaught instanceof Error);
    assert.equal(processedEvents.has("msg_retry_1"), false);

    const retryOk = makeRes();
    await handleResendWebhook(
      makeResendReq({ body: retryPayload, headers: { "svix-id": "msg_retry_1", "svix-timestamp": nowTs, "svix-signature": retrySig } }),
      retryOk.res,
      (e) => { if (e) throw e; }
    );
    assert.equal(retryOk.state.statusCode, 200);
    assert.equal(retryOk.state.body?.duplicate, false);
    assert.equal(outbox.get("re_2")?.delivery_status, "delivered");
    assert.equal(processedEvents.has("msg_retry_1"), true);
  } finally {
    env.NODE_ENV = origNodeEnv;
    env.RESEND_WEBHOOK_SECRET = origSecret;
    setTestPool(null);
  }
});
