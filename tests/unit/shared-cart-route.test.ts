import { beforeEach, describe, expect, it, vi } from "vitest";

const { createSupabaseServerClient, consumeRateLimit, rpc } = vi.hoisted(() => ({
  createSupabaseServerClient: vi.fn(),
  consumeRateLimit: vi.fn(),
  rpc: vi.fn(),
}));

vi.mock("@/lib/supabase/server", () => ({ createSupabaseServerClient }));
vi.mock("@/lib/server/rate-limit", () => ({ consumeRateLimit }));

import { POST } from "@/app/api/storefront/cart/route";

const customerId = "c82b31c1-8c38-4f40-94f5-046a9ac22389";
const variantId = "014ca5c9-12b2-4b1e-831c-33e62219fb26";

function request(body: unknown, origin = "http://localhost:3000") {
  return new Request("http://localhost:3000/api/storefront/cart", {
    method: "POST",
    headers: { "Content-Type": "application/json", Origin: origin, Host: "localhost:3000" },
    body: JSON.stringify(body),
  });
}

describe("authenticated shared cart route", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    consumeRateLimit.mockReturnValue(true);
    rpc.mockResolvedValue({ data: "4f8e5423-8e53-4022-8d0e-dd544b8a11d2", error: null });
    createSupabaseServerClient.mockResolvedValue({
      auth: { getUser: vi.fn().mockResolvedValue({ data: { user: { id: customerId } }, error: null }) },
      rpc,
    });
  });

  it("rejects a cross-origin request before touching the authenticated backend", async () => {
    const response = await POST(request({ operation: "clear" }, "https://attacker.example"));
    expect(response.status).toBe(403);
    expect(createSupabaseServerClient).not.toHaveBeenCalled();
  });

  it("rejects malformed cart mutations without invoking a database RPC", async () => {
    const response = await POST(request({ operation: "add", item: { productId: "product-1", quantity: 11 } }));
    expect(response.status).toBe(400);
    expect(rpc).not.toHaveBeenCalled();
  });

  it("requires an authenticated account for shared cart writes", async () => {
    createSupabaseServerClient.mockResolvedValueOnce({
      auth: { getUser: vi.fn().mockResolvedValue({ data: { user: null }, error: null }) },
      rpc,
    });
    const response = await POST(request({ operation: "add", item: { variantId, quantity: 1 } }));
    expect(response.status).toBe(401);
    expect(rpc).not.toHaveBeenCalled();
  });

  it("sends typed add and multi-item builder changes to the serialized owner RPC", async () => {
    const response = await POST(request({
      operation: "addMany",
      items: [{ variantId, quantity: 1 }, { productId: "ref-switch-01", quantity: 2 }],
    }));
    expect(response.status).toBe(200);
    expect(rpc).toHaveBeenCalledWith("mutate_my_cart", {
      p_operation: "addMany",
      p_items: [
        { variantId, quantity: 1 },
        { productId: "ref-switch-01", quantity: 2 },
      ],
    });
  });

  it("returns a conflict when the database says an item is no longer sellable", async () => {
    rpc.mockResolvedValueOnce({ data: null, error: { code: "P0002" } });
    const response = await POST(request({ operation: "set", item: { variantId, quantity: 2 } }));
    expect(response.status).toBe(409);
    expect((await response.json()).error).toContain("ya no está disponible");
  });
});
