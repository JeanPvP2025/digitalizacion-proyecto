import { beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/chatbot/route";
import { getCatalogData } from "@/lib/catalog-repository";
import { demoProducts } from "@/lib/catalog";

vi.mock("@/lib/catalog-repository", () => ({ getCatalogData: vi.fn() }));

beforeEach(() => {
  vi.mocked(getCatalogData).mockResolvedValue({ source: "demo", products: demoProducts, categories: [] });
});

describe("POST /api/chatbot API route", () => {
  it("does not substitute demo products when the connected catalog fails", async () => {
    vi.mocked(getCatalogData).mockResolvedValue({ source: "error", products: [], categories: [], message: "Unavailable" });
    const response = await POST(new Request("http://localhost/api/chatbot", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message: "Recomiéndame un switch" }),
    }));
    expect(response.status).toBe(503);
    expect((await response.json()).products).toBeUndefined();
  });

  it("keeps an empty connected catalog empty", async () => {
    vi.mocked(getCatalogData).mockResolvedValue({ source: "supabase", products: [], categories: [] });
    const response = await POST(new Request("http://localhost/api/chatbot", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message: "Recomiéndame un switch Ubiquiti con PoE" }),
    }));
    expect(response.status).toBe(200);
    expect((await response.json()).products ?? []).toHaveLength(0);
  });
  it("returns welcome payload on empty message", async () => {
    const req = new Request("http://localhost:3000/api/chatbot", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message: "" }),
    });

    const res = await POST(req);
    expect(res.status).toBe(200);

    const data = await res.json();
    expect(data.success).toBe(true);
    expect(data.text).toContain("Asistente NODRIA");
    expect(data.quickReplies).toBeDefined();
  });

  it("returns product recommendations with cards on relevant query", async () => {
    const req = new Request("http://localhost:3000/api/chatbot", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message: "Recomiéndame un switch Ubiquiti con PoE" }),
    });

    const res = await POST(req);
    expect(res.status).toBe(200);

    const data = await res.json();
    expect(data.success).toBe(true);
    expect(data.products).toBeDefined();
    expect(data.products.length).toBeGreaterThan(0);
    expect(data.products[0].product.brand.toLowerCase()).toContain("ubiquiti");
  });

  it("handles PC Builder Pro queries and links", async () => {
    const req = new Request("http://localhost:3000/api/chatbot", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message: "¿Cómo sé si el procesador es compatible con la placa?" }),
    });

    const res = await POST(req);
    expect(res.status).toBe(200);

    const data = await res.json();
    expect(data.success).toBe(true);
    expect(data.text).toContain("Socket");
    expect(data.text).toContain("AM5");
  });

  it("rejects oversized message bodies with 400 Bad Request", async () => {
    const req = new Request("http://localhost:3000/api/chatbot", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message: "a".repeat(600) }),
    });

    const res = await POST(req);
    expect(res.status).toBe(400);

    const data = await res.json();
    expect(data.error).toBeDefined();
  });
});
