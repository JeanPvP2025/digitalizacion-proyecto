import { afterEach, describe, expect, it, vi } from "vitest";

const { createClientMock } = vi.hoisted(() => ({ createClientMock: vi.fn() }));

vi.mock("@supabase/supabase-js", () => ({ createClient: createClientMock }));

import { createSupabaseServiceClient } from "@/lib/supabase/service-client";
import { verifyPortableJwt } from "@/lib/supabase/portable-auth";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  createClientMock.mockReset();
});

describe("server-side Supabase service client", () => {
  it("uses a short-lived local service token while retaining the publishable API key", async () => {
    vi.stubEnv("NODRIA_PORTABLE_RUNTIME", "true");
    vi.stubEnv("NODRIA_NETWORK_MODE", "lan");
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("PORT", "3400");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "portable-anon-key");
    vi.stubEnv("PGRST_JWT_SECRET", "local-test-jwt-secret-that-is-at-least-32-bytes-long");
    const fetchMock = vi.fn().mockResolvedValue(new Response("{}", { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    createClientMock.mockReturnValue({ rpc: vi.fn() });

    const client = createSupabaseServiceClient();
    expect(client).not.toBeNull();
    expect(createClientMock).toHaveBeenCalledTimes(1);
    const [url, apiKey, options] = createClientMock.mock.calls[0] as [
      string,
      string,
      { auth: object; global: { fetch: typeof fetch } },
    ];
    expect(url).toBe("http://127.0.0.1:3400/api/supabase-local");
    expect(apiKey).toBe("portable-anon-key");

    await options.global.fetch("http://127.0.0.1:3400/api/supabase-local/rest/v1/rpc/resolve_demo_payment", {
      method: "POST",
      headers: { apikey: apiKey, authorization: "Bearer untrusted-token" },
    });

    const [requestUrl, requestInit] = fetchMock.mock.calls[0] as [RequestInfo | URL, RequestInit];
    const headers = new Headers(requestInit.headers);
    expect(String(requestUrl)).toContain("/rpc/resolve_demo_payment");
    expect(headers.get("apikey")).toBe("portable-anon-key");
    expect(headers.get("authorization")).toMatch(/^Bearer [A-Za-z0-9_.-]+$/);
    expect(headers.get("authorization")).not.toBe("Bearer untrusted-token");

    const token = headers.get("authorization")!.slice("Bearer ".length);
    const claims = verifyPortableJwt(token, "local-test-jwt-secret-that-is-at-least-32-bytes-long");
    expect(claims?.role).toBe("service_role");
    if (!claims) throw new Error("The generated portable service token did not verify.");
    expect(claims.exp - claims.iat).toBeLessThanOrEqual(60);
  });

  it("keeps the configured online service credential path", () => {
    vi.stubEnv("NODRIA_PORTABLE_RUNTIME", "");
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://project.example");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "sb_publishable_test");
    vi.stubEnv("SUPABASE_SECRET_KEY", "sb_secret_test");
    createClientMock.mockReturnValue({ rpc: vi.fn() });

    expect(createSupabaseServiceClient()).not.toBeNull();
    expect(createClientMock).toHaveBeenCalledWith(
      "https://project.example",
      "sb_secret_test",
      { auth: expect.objectContaining({ persistSession: false }) },
    );
  });

  it("fails closed when portable service-token configuration is missing", () => {
    vi.stubEnv("NODRIA_PORTABLE_RUNTIME", "true");
    vi.stubEnv("NODRIA_NETWORK_MODE", "local");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "portable-anon-key");
    vi.stubEnv("PGRST_JWT_SECRET", "short");

    expect(createSupabaseServiceClient()).toBeNull();
    expect(createClientMock).not.toHaveBeenCalled();
  });
});
