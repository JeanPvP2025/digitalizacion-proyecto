import { beforeEach, describe, expect, it, vi } from "vitest";

const { createSupabaseServerClient, consumeRateLimit, rpc } = vi.hoisted(() => ({
  createSupabaseServerClient: vi.fn(),
  consumeRateLimit: vi.fn(),
  rpc: vi.fn(),
}));

vi.mock("@/lib/supabase/server", () => ({ createSupabaseServerClient }));
vi.mock("@/lib/server/rate-limit", () => ({ consumeRateLimit }));

import { GET, POST } from "@/app/api/storefront/preferences/route";

const userId = "82da1f81-47ce-4a9f-b4f3-aad017495ea7";
const productId = "a9c92b20-9196-4b37-9445-1d2650cbf31c";
const state = {
  favorites: [productId],
  compareProductIds: [productId],
  recentSearches: ["switch poe"],
  savedBuilds: [{
    id: "build-1",
    name: "Equipo oficina",
    savedAt: "2026-12-02T10:00:00.000Z",
    selection: {
      cpu: null, motherboard: null, memory: null, case: null,
      gpu: null, psu: null, storage: null, cooler: null,
    },
  }],
};

function request(body: unknown, origin = "http://localhost:3000") {
  return new Request("http://localhost:3000/api/storefront/preferences", {
    method: "POST",
    headers: { "Content-Type": "application/json", Origin: origin, Host: "localhost:3000" },
    body: JSON.stringify(body),
  });
}

describe("account-scoped storefront preferences route", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    consumeRateLimit.mockReturnValue(true);
    rpc.mockResolvedValue({ data: state, error: null });
    createSupabaseServerClient.mockResolvedValue({
      auth: { getUser: vi.fn().mockResolvedValue({ data: { user: { id: userId } }, error: null }) },
      rpc,
    });
  });

  it("keeps unauthenticated preference state in the browser", async () => {
    createSupabaseServerClient.mockResolvedValueOnce(null);
    const response = await GET();
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ mode: "browser" });
    expect(rpc).not.toHaveBeenCalled();
  });

  it("loads only the authenticated user's state without caching it", async () => {
    const response = await GET();
    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toContain("no-store");
    expect(await response.json()).toEqual({ mode: "shared", owner: userId, state });
    expect(rpc).toHaveBeenCalledWith("get_my_store_preferences");
  });

  it("rejects cross-origin writes before creating a backend client", async () => {
    const response = await POST(request({ operation: "favorite.add", productId }, "https://attacker.example"));
    expect(response.status).toBe(403);
    expect(createSupabaseServerClient).not.toHaveBeenCalled();
  });

  it("requires a session before writing account data", async () => {
    createSupabaseServerClient.mockResolvedValueOnce({
      auth: { getUser: vi.fn().mockResolvedValue({ data: { user: null }, error: null }) },
      rpc,
    });
    const response = await POST(request({ operation: "favorite.add", productId }));
    expect(response.status).toBe(401);
    expect(rpc).not.toHaveBeenCalled();
  });

  it("rejects oversized preference bodies before parsing or persistence", async () => {
    const large = new Request("http://localhost:3000/api/storefront/preferences", {
      method: "POST",
      headers: { Origin: "http://localhost:3000", Host: "localhost:3000" },
      body: "x".repeat(65_537),
    });
    const response = await POST(large);
    expect(response.status).toBe(413);
    expect(rpc).not.toHaveBeenCalled();
  });

  it("rejects invalid saved-build selection keys", async () => {
    const response = await POST(request({
      operation: "build.upsert",
      build: { ...state.savedBuilds[0], selection: { cpu: null } },
    }));
    expect(response.status).toBe(400);
    expect(rpc).not.toHaveBeenCalled();
  });

  it("sends typed mutations to the row-locked owner RPC", async () => {
    const response = await POST(request({ operation: "favorite.add", productId }));
    expect(response.status).toBe(200);
    expect(rpc).toHaveBeenCalledWith("mutate_my_store_preferences", {
      p_operation: "favorite.add",
      p_payload: { productId },
    });
  });

  it("imports previous browser state through the additive merge operation", async () => {
    const response = await POST(request({ operation: "merge", state }));
    expect(response.status).toBe(200);
    expect(rpc).toHaveBeenCalledWith("mutate_my_store_preferences", {
      p_operation: "merge",
      p_payload: state,
    });
  });

  it("returns a conflict when the product was unpublished before saving", async () => {
    rpc.mockResolvedValueOnce({ data: null, error: { code: "P0002" } });
    const response = await POST(request({ operation: "favorite.add", productId }));
    expect(response.status).toBe(409);
  });
});
