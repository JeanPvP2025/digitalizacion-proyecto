import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { checkPortableDatabaseHealth } from "@/lib/supabase/portable-auth";

describe("portable database readiness probe", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
  });

  it("uses a bounded server-side RPC against the loopback PostgREST service", async () => {
    vi.stubEnv("POSTGREST_INTERNAL_URL", "http://127.0.0.1:60123");
    vi.stubEnv("PGRST_JWT_SECRET", "test-only-secret-with-at-least-thirty-two-bytes");
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response("null", { status: 200 }));

    await expect(checkPortableDatabaseHealth()).resolves.toBeUndefined();

    expect(fetchSpy).toHaveBeenCalledOnce();
    const [target, init] = fetchSpy.mock.calls[0]!;
    expect(String(target)).toBe("http://127.0.0.1:60123/rpc/nodria_local_auth_get_user");
    expect(init?.method).toBe("POST");
    expect(init?.signal).toBeInstanceOf(AbortSignal);
    expect(JSON.parse(String(init?.body))).toEqual({
      p_user_id: expect.stringMatching(/^[0-9a-f-]{36}$/i),
      p_session_id: expect.stringMatching(/^[0-9a-f-]{36}$/i),
    });
  });

  it("does not report readiness when the database RPC is unavailable", async () => {
    vi.stubEnv("POSTGREST_INTERNAL_URL", "http://127.0.0.1:60123");
    vi.stubEnv("PGRST_JWT_SECRET", "test-only-secret-with-at-least-thirty-two-bytes");
    vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response("{}", { status: 503 }));

    await expect(checkPortableDatabaseHealth()).rejects.toThrow("Local authentication database request failed.");
  });
});
