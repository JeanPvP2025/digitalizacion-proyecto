import assert from "node:assert/strict";
import http from "node:http";
import test from "node:test";
import { testHttpFetch } from "./test-http-transport.mjs";

test("portable test transport buffers responses and preserves status, headers and request bodies", async (t) => {
  const server = http.createServer((request, response) => {
    if (request.url === "/redirect") {
      response.writeHead(302, { location: "/echo" }).end();
      return;
    }
    if (request.url === "/empty") {
      response.writeHead(204).end();
      return;
    }
    const chunks = [];
    request.on("data", (chunk) => chunks.push(chunk));
    request.on("end", () => {
      response.writeHead(201, { "content-type": "application/json", "x-test": "present" });
      response.end(JSON.stringify({ method: request.method, body: Buffer.concat(chunks).toString() }));
    });
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const base = `http://127.0.0.1:${server.address().port}`;
  const response = await testHttpFetch(`${base}/echo`, { method: "POST", body: "payload" });
  assert.equal(response.status, 201);
  assert.equal(response.headers.get("x-test"), "present");
  assert.deepEqual(await response.clone().json(), { method: "POST", body: "payload" });
  assert.deepEqual(await response.json(), { method: "POST", body: "payload" });
  assert.equal((await testHttpFetch(`${base}/empty`)).status, 204);
  assert.equal((await testHttpFetch(`${base}/redirect`)).status, 201);
  await assert.rejects(testHttpFetch(`${base}/redirect`, { redirect: "error" }));
  await assert.rejects(testHttpFetch("http://example.com/"));
  await Promise.all(Array.from({ length: 20 }, async () => {
    assert.equal((await testHttpFetch(`${base}/echo`)).status, 201);
  }));
});
