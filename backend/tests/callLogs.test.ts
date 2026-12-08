import assert from "node:assert/strict";
import test from "node:test";
import type { Pool, QueryResult } from "pg";
import { setTestPool } from "../src/config/database";
import { env } from "../src/config/env";
import { listCallLogs } from "../src/controllers/communicationController";

function makeReq(queryParams: Record<string, string> = {}) {
  return {
    query: queryParams,
  } as unknown as Parameters<typeof listCallLogs>[0];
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
    } as unknown as Parameters<typeof listCallLogs>[1],
  };
}

test("listCallLogs works without Twilio credentials, omits invalid conv alias, and supports filters", async () => {
  const origSid = env.TWILIO_ACCOUNT_SID;
  const origToken = env.TWILIO_AUTH_TOKEN;
  const capturedQueries: Array<{ sql: string; params: unknown[] }> = [];

  setTestPool({
    query: async (sql: string, params: unknown[] = []): Promise<QueryResult> => {
      capturedQueries.push({ sql, params });
      return { rows: [], rowCount: 0, command: "SELECT", oid: 0, fields: [] };
    },
  } as unknown as Pool);

  try {
    env.TWILIO_ACCOUNT_SID = undefined;
    env.TWILIO_AUTH_TOKEN = undefined;

    // 1. Empty calls with no filters -> 200 { success: true, calls: [] }
    const r1 = makeRes();
    await listCallLogs(makeReq(), r1.res, (err) => {
      if (err) throw err;
    });
    assert.equal(r1.state.statusCode, 200);
    assert.deepEqual(r1.state.body, { success: true, calls: [] });
    assert.equal(capturedQueries[0].sql.includes("conv.deleted_at"), false);
    assert.equal(capturedQueries[0].params.length, 0);

    // 2. With customerId + search filters
    const r2 = makeRes();
    await listCallLogs(makeReq({ customerId: "cust-1", search: "Bristol" }), r2.res, (err) => {
      if (err) throw err;
    });
    assert.equal(r2.state.statusCode, 200);
    assert.equal(capturedQueries[1].sql.includes("cl.customer_id = $1"), true);
    assert.deepEqual(capturedQueries[1].params, ["cust-1", "%Bristol%"]);

    // 3. Database error forwards safely to error handler without throwing unhandled
    setTestPool({
      query: async () => {
        throw new Error("Simulated DB connection timeout");
      },
    } as unknown as Pool);
    let forwardedErr: unknown = null;
    await listCallLogs(makeReq(), makeRes().res, (err) => {
      forwardedErr = err;
    });
    assert.ok(forwardedErr instanceof Error);
  } finally {
    env.TWILIO_ACCOUNT_SID = origSid;
    env.TWILIO_AUTH_TOKEN = origToken;
    setTestPool(null);
  }
});
