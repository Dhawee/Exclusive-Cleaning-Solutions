import assert from "node:assert/strict";
import http from "node:http";
import test from "node:test";
import { createApp } from "../src/app";

async function startTestServer() {
  const app = createApp();
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", () => resolve()));
  const address = server.address();
  if (!address || typeof address === "string") {
    throw new Error("Failed to bind test server");
  }
  return { server, baseUrl: `http://127.0.0.1:${address.port}` };
}

test("CORS allows production custom domains on OPTIONS preflight and preserves healthcheck", async () => {
  const { server, baseUrl } = await startTestServer();
  try {
    for (const origin of [
      "https://www.exclusivecleaningsolutions.co.uk",
      "https://exclusivecleaningsolutions.co.uk",
    ]) {
      const res = await fetch(`${baseUrl}/api/admin/auth/login`, {
        method: "OPTIONS",
        headers: {
          Origin: origin,
          "Access-Control-Request-Method": "POST",
          "Access-Control-Request-Headers": "Content-Type, Authorization",
        },
      });
      assert.equal(res.status, 204);
      assert.equal(res.headers.get("access-control-allow-origin"), origin);
      assert.equal(res.headers.get("access-control-allow-credentials"), "true");
      const methods = res.headers.get("access-control-allow-methods") || "";
      for (const m of ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"]) {
        assert.ok(methods.includes(m), `Expected ${m} in Access-Control-Allow-Methods`);
      }
      const allowHeaders = (res.headers.get("access-control-allow-headers") || "").toLowerCase();
      assert.ok(allowHeaders.includes("content-type"));
      assert.ok(allowHeaders.includes("authorization"));
    }

    const blocked = await fetch(`${baseUrl}/api/admin/auth/login`, {
      method: "OPTIONS",
      headers: {
        Origin: "https://unauthorized.example.com",
        "Access-Control-Request-Method": "POST",
      },
    });
    assert.equal(blocked.headers.get("access-control-allow-origin"), null);

    const health = await fetch(`${baseUrl}/health`);
    assert.ok(health.status === 200 || health.status === 503);
    const body = (await health.json()) as { service?: string };
    assert.equal(body.service, "exclusive-cleaning-backend");
  } finally {
    await new Promise<void>((resolve, reject) => server.close((err) => (err ? reject(err) : resolve())));
  }
});
