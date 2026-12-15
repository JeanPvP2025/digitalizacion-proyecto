import { describe, expect, it } from "vitest";
import { readLimitedBody } from "@/lib/server/read-limited-body";
import { hasSameOrigin } from "@/lib/server/same-origin";

describe("bounded request bodies", () => {
  it("rejects declared bodies over the limit without reading them", async () => {
    const request = new Request("http://nodria.local/api", {
      method: "POST",
      headers: { "content-length": "100" },
      body: "small",
    });
    await expect(readLimitedBody(request, 10)).resolves.toEqual({ ok: false, reason: "too-large" });
  });

  it("limits actual UTF-8 bytes when a client omits the content-length header", async () => {
    const request = new Request("http://nodria.local/api", { method: "POST", body: "ññ" });
    await expect(readLimitedBody(request, 3)).resolves.toEqual({ ok: false, reason: "too-large" });
  });

  it("rejects malformed UTF-8 instead of silently replacing invalid bytes", async () => {
    const request = new Request("http://nodria.local/api", { method: "POST", body: new Uint8Array([0xff]) });
    await expect(readLimitedBody(request, 10)).resolves.toEqual({ ok: false, reason: "invalid-encoding" });
  });

  it("reads valid bounded UTF-8 bodies", async () => {
    const request = new Request("http://nodria.local/api", { method: "POST", body: "ñ" });
    await expect(readLimitedBody(request, 2)).resolves.toEqual({ ok: true, text: "ñ" });
  });
});

describe("same-origin mutation validation", () => {
  function makeRequest(origin: string, extraHeaders: Record<string, string> = {}) {
    return new Request("http://127.0.0.1:3000/api", {
      method: "POST",
      headers: { Origin: origin, Host: "nodria.local:3000", ...extraHeaders },
    });
  }

  it("accepts the visible LAN origin when the reverse proxy protocol is forwarded", () => {
    expect(hasSameOrigin(makeRequest("https://nodria.local:3000", { "x-forwarded-proto": "https, http" }))).toBe(true);
  });

  it("rejects cross-origin, credential-bearing, null and path-bearing origins", () => {
    expect(hasSameOrigin(makeRequest("https://attacker.example"))).toBe(false);
    expect(hasSameOrigin(makeRequest("https://user@nodria.local:3000"))).toBe(false);
    expect(hasSameOrigin(makeRequest("null"))).toBe(false);
    expect(hasSameOrigin(makeRequest("http://nodria.local:3000/elsewhere"))).toBe(false);
  });
});
