import assert from "node:assert/strict";
import test from "node:test";
import type { Pool, PoolClient, QueryResult } from "pg";
import { setTestPool } from "../src/config/database";
import { env } from "../src/config/env";
import { submitPublicQuote } from "../src/controllers/publicController";
import { processPendingOutboxBatch } from "../src/services/emailOutboxService";

interface FakeState {
  idempotency: Map<string, Record<string, unknown>>;
  quotes: Array<Record<string, unknown>>;
  outbox: Array<Record<string, unknown>>;
  notifications: Array<Record<string, unknown>>;
  events: Array<Record<string, unknown>>;
  quoteSeq: number;
  failNextQuoteInsert: boolean;
  lockQueue: Map<string, Promise<void>>;
}

function createFakePool(state: FakeState): Pool {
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

    if (text.startsWith("SELECT response_payload FROM public.quote_idempotency_keys")) {
      const key = String(params[0]);
      const found = state.idempotency.get(key);
      return {
        rows: found ? [{ response_payload: found }] : [],
        rowCount: found ? 1 : 0,
        command: "SELECT",
        oid: 0,
        fields: [],
      };
    }

    if (text.startsWith("INSERT INTO public.quote_idempotency_keys")) {
      const key = String(params[0]);
      if (!state.idempotency.has(key)) {
        state.idempotency.set(key, JSON.parse(String(params[4])));
      }
      return { rows: [], rowCount: 1, command: "INSERT", oid: 0, fields: [] };
    }

    if (text.includes("next_ecs_reference")) {
      state.quoteSeq += 1;
      const ref = `ECS-REQ-${String(state.quoteSeq).padStart(4, "0")}`;
      return { rows: [{ ref }], rowCount: 1, command: "SELECT", oid: 0, fields: [] };
    }

    if (text.includes("FROM public.customers WHERE LOWER(email)")) {
      return { rows: [], rowCount: 0, command: "SELECT", oid: 0, fields: [] };
    }

    if (text.startsWith("INSERT INTO public.customers")) {
      return {
        rows: [{ id: "cust-uuid-1", full_name: params[0], email: params[1], phone: params[2] }],
        rowCount: 1,
        command: "INSERT",
        oid: 0,
        fields: [],
      };
    }

    if (text.includes("FROM public.cleaning_services")) {
      return { rows: [{ id: "svc-uuid-1" }], rowCount: 1, command: "SELECT", oid: 0, fields: [] };
    }

    if (text.startsWith("INSERT INTO public.quote_requests")) {
      if (state.failNextQuoteInsert) {
        state.failNextQuoteInsert = false;
        throw new Error("Simulated transient database error");
      }
      const id = `quote-uuid-${state.quotes.length + 1}`;
      const row = { id, reference_code: String(params[0]), created_at: new Date().toISOString() };
      state.quotes.push(row);
      return { rows: [row], rowCount: 1, command: "INSERT", oid: 0, fields: [] };
    }

    if (text.startsWith("INSERT INTO public.conversations")) {
      return { rows: [{ id: `conv-${state.quotes.length}` }], rowCount: 1, command: "INSERT", oid: 0, fields: [] };
    }

    if (text.startsWith("INSERT INTO public.email_outbox")) {
      const dedupeKey = String(params[0]);
      if (!state.outbox.some((o) => o.dedupe_key === dedupeKey)) {
        state.outbox.push({
          id: `outbox-${state.outbox.length + 1}`,
          dedupe_key: dedupeKey,
          email_type: params[1],
          recipient_email: params[2],
          subject: params[3],
          payload: JSON.parse(String(params[4])),
          status: "pending",
          attempts: 0,
          max_attempts: 5,
        });
      }
      return { rows: [], rowCount: 1, command: "INSERT", oid: 0, fields: [] };
    }

    if (text.startsWith("INSERT INTO public.notifications")) {
      state.notifications.push({ title: params[1] });
      return { rows: [{ id: `notif-${state.notifications.length}` }], rowCount: 1, command: "INSERT", oid: 0, fields: [] };
    }

    if (text.startsWith("WITH due AS")) {
      const due = state.outbox.filter((o) => o.status === "pending");
      for (const row of due) {
        row.status = "processing";
        row.attempts = Number(row.attempts) + 1;
      }
      return { rows: due, rowCount: due.length, command: "UPDATE", oid: 0, fields: [] };
    }

    if (text.startsWith("UPDATE public.email_outbox SET status = 'sent'")) {
      const row = state.outbox.find((o) => o.id === params[0]);
      if (row) {
        row.status = "sent";
        row.provider_message_id = params[1];
      }
      return { rows: [], rowCount: 1, command: "UPDATE", oid: 0, fields: [] };
    }

    if (text.startsWith("UPDATE public.email_outbox SET status = 'pending'")) {
      const row = state.outbox.find((o) => o.id === params[0]);
      if (row) {
        row.status = "pending";
        row.last_error = params[2];
      }
      return { rows: [], rowCount: 1, command: "UPDATE", oid: 0, fields: [] };
    }

    if (text.startsWith("UPDATE public.email_outbox SET status = 'failed'")) {
      const row = state.outbox.find((o) => o.id === params[0]);
      if (row) {
        row.status = "failed";
        row.last_error = params[1];
      }
      return { rows: [], rowCount: 1, command: "UPDATE", oid: 0, fields: [] };
    }

    if (text.startsWith("INSERT INTO public.integration_events")) {
      state.events.push({ event_type: params[1], status: params[3] });
      return { rows: [], rowCount: 1, command: "INSERT", oid: 0, fields: [] };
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

  return {
    query: runQuery,
    connect: async () => client,
  } as unknown as Pool;
}

function makeQuoteReq(idempotencyKey: string) {
  return {
    body: {
      fullName: "Jane Customer",
      email: "jane@example.com",
      phone: "07700900123",
      serviceType: "Residential Cleaning",
      postcode: "BS16 1GE",
      privacyConsent: true,
      idempotencyKey,
    },
  } as unknown as Parameters<typeof submitPublicQuote>[0];
}

function makeRes() {
  const res: { statusCode: number; body: Record<string, unknown> | null } = {
    statusCode: 200,
    body: null,
  };
  return {
    resObj: res,
    res: {
      status(code: number) {
        res.statusCode = code;
        return this;
      },
      json(payload: Record<string, unknown>) {
        res.body = payload;
        return this;
      },
    } as unknown as Parameters<typeof submitPublicQuote>[1],
  };
}

test("Quote idempotency handles first submit, retry, concurrent duplicates, new key, and failure-then-retry", async () => {
  const state: FakeState = {
    idempotency: new Map(),
    quotes: [],
    outbox: [],
    notifications: [],
    events: [],
    quoteSeq: 0,
    failNextQuoteInsert: false,
    lockQueue: new Map(),
  };
  setTestPool(createFakePool(state));

  try {
    const key1 = "11111111-1111-4111-8111-111111111111";

    // 1. First submission
    const r1 = makeRes();
    await submitPublicQuote(makeQuoteReq(key1), r1.res, (err) => {
      if (err) throw err;
    });
    assert.equal(r1.resObj.statusCode, 200);
    assert.equal(r1.resObj.body?.quoteId, "ECS-REQ-0001");
    assert.equal(state.quotes.length, 1);
    assert.equal(state.outbox.length, 2);

    // 2. Repeated submission with the same idempotency key
    const r2 = makeRes();
    await submitPublicQuote(makeQuoteReq(key1), r2.res, (err) => {
      if (err) throw err;
    });
    assert.equal(r2.resObj.statusCode, 200);
    assert.equal(r2.resObj.body?.quoteId, "ECS-REQ-0001");
    assert.equal(state.quotes.length, 1);
    assert.equal(state.outbox.length, 2);

    // 3. Concurrent duplicate requests with a fresh key
    const key2 = "22222222-2222-4222-8222-222222222222";
    const c1 = makeRes();
    const c2 = makeRes();
    await Promise.all([
      submitPublicQuote(makeQuoteReq(key2), c1.res, (err) => {
        if (err) throw err;
      }),
      submitPublicQuote(makeQuoteReq(key2), c2.res, (err) => {
        if (err) throw err;
      }),
    ]);
    assert.equal(c1.resObj.body?.quoteId, "ECS-REQ-0002");
    assert.equal(c2.resObj.body?.quoteId, "ECS-REQ-0002");
    assert.equal(state.quotes.length, 2);
    assert.equal(state.outbox.length, 4);

    // 4. Failure then retry with the same key
    const key3 = "33333333-3333-4333-8333-333333333333";
    state.failNextQuoteInsert = true;
    const f1 = makeRes();
    let caughtErr: unknown = null;
    await submitPublicQuote(makeQuoteReq(key3), f1.res, (err) => {
      caughtErr = err;
    });
    assert.ok(caughtErr instanceof Error);
    assert.equal(state.quotes.length, 2);

    const f2 = makeRes();
    await submitPublicQuote(makeQuoteReq(key3), f2.res, (err) => {
      if (err) throw err;
    });
    assert.equal(f2.resObj.statusCode, 200);
    assert.equal(f2.resObj.body?.quoteId, "ECS-REQ-0004");
    assert.equal(state.quotes.length, 3);
  } finally {
    setTestPool(null);
  }
});

test("Email outbox worker marks sent, schedules retry on transient failure, and marks failed after max attempts", async () => {
  const state: FakeState = {
    idempotency: new Map(),
    quotes: [],
    outbox: [
      {
        id: "o-1",
        dedupe_key: "quote:1:admin",
        email_type: "quote_admin_alert",
        recipient_email: "contactus@exclusivecleaningsolutions.co.uk",
        subject: "Test",
        payload: {},
        status: "pending",
        attempts: 0,
        max_attempts: 2,
      },
    ],
    notifications: [],
    events: [],
    quoteSeq: 0,
    failNextQuoteInsert: false,
    lockQueue: new Map(),
  };
  setTestPool(createFakePool(state));

  try {
    const first = await processPendingOutboxBatch(10, async () => ({
      sent: false,
      deliveryMode: "resend",
      providerId: null,
      rfcMessageId: "<m1@test>",
      error: "Temporary 503",
    }));
    assert.equal(first.retried, 1);
    assert.equal(state.outbox[0].status, "pending");

    const second = await processPendingOutboxBatch(10, async () => ({
      sent: false,
      deliveryMode: "resend",
      providerId: null,
      rfcMessageId: "<m1@test>",
      error: "Permanent 422",
    }));
    assert.equal(second.failed, 1);
    assert.equal(state.outbox[0].status, "failed");
    assert.equal(state.events.length, 1);

    state.outbox.push({
      id: "o-2",
      dedupe_key: "quote:2:customer",
      email_type: "quote_customer_confirmation",
      recipient_email: "jane@example.com",
      subject: "Test 2",
      payload: {},
      status: "pending",
      attempts: 0,
      max_attempts: 5,
    });
    const third = await processPendingOutboxBatch(10, async () => ({
      sent: true,
      deliveryMode: "resend",
      providerId: "re_123",
      rfcMessageId: "<m2@test>",
    }));
    assert.equal(third.sent, 1);
    assert.equal(state.outbox[1].status, "sent");
    assert.equal(state.outbox[1].provider_message_id, "re_123");
  } finally {
    setTestPool(null);
  }
});

test("Email outbox preserves pending jobs when RESEND_API_KEY is missing and delivers them once configured", async () => {
  const origKey = env.RESEND_API_KEY;
  let dbQueriesWhileUnconfigured = 0;

  const state: FakeState = {
    idempotency: new Map(),
    quotes: [],
    outbox: [
      {
        id: "o-unconf-1",
        dedupe_key: "quote:unconf:admin",
        email_type: "quote_admin_alert",
        recipient_email: "contactus@exclusivecleaningsolutions.co.uk",
        subject: "Pending Quote Alert",
        payload: {
          referenceCode: "ECS-REQ-0001",
          customerName: "Jane Customer",
          customerEmail: "jane@example.com",
          customerPhone: "07700900123",
          serviceType: "Residential Cleaning",
          postcode: "BS16 1GE",
        },
        status: "pending",
        attempts: 0,
        max_attempts: 5,
      },
    ],
    notifications: [],
    events: [],
    quoteSeq: 0,
    failNextQuoteInsert: false,
    lockQueue: new Map(),
  };

  const basePool = createFakePool(state);
  setTestPool({
    connect: () => basePool.connect(),
    query: async (sql: string, params?: unknown[]) => {
      if (!env.RESEND_API_KEY) dbQueriesWhileUnconfigured += 1;
      return basePool.query(sql, params);
    },
  } as unknown as Pool);

  try {
    // 1. RESEND_API_KEY missing: repeated batch runs do not query/claim, do not consume attempts, keep status pending
    env.RESEND_API_KEY = undefined;
    const run1 = await processPendingOutboxBatch(10);
    const run2 = await processPendingOutboxBatch(10);
    assert.deepEqual(run1, { processed: 0, sent: 0, retried: 0, failed: 0 });
    assert.deepEqual(run2, { processed: 0, sent: 0, retried: 0, failed: 0 });
    assert.equal(dbQueriesWhileUnconfigured, 0);
    assert.equal(state.outbox[0].status, "pending");
    assert.equal(state.outbox[0].attempts, 0);

    // 2. Local deliveryMode returned by a dispatcher also preserves pending & restores attempts
    const localRun = await processPendingOutboxBatch(10, async () => ({
      sent: true,
      deliveryMode: "local",
      providerId: "local-1",
      rfcMessageId: "<local-1@test>",
    }));
    assert.equal(localRun.sent, 0);
    assert.equal(state.outbox[0].status, "pending");

    // 3. RESEND_API_KEY subsequently configured: pending job becomes eligible and is delivered
    env.RESEND_API_KEY = "re_test_configured_key";
    const configuredRun = await processPendingOutboxBatch(10, async () => ({
      sent: true,
      deliveryMode: "resend",
      providerId: "re_live_1",
      rfcMessageId: "<live-1@test>",
    }));
    assert.equal(configuredRun.sent, 1);
    assert.equal(state.outbox[0].status, "sent");
    assert.equal(state.outbox[0].provider_message_id, "re_live_1");
  } finally {
    env.RESEND_API_KEY = origKey;
    setTestPool(null);
  }
});
