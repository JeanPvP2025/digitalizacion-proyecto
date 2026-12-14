import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { demoProducts } from "@/lib/catalog";

const supabaseMock = vi.hoisted(() => ({ createClient: vi.fn() }));
vi.mock("@supabase/supabase-js", () => ({ createClient: supabaseMock.createClient }));

const environmentKeys = ["NODE_ENV", "DEMO_MODE", "NEXT_PUBLIC_SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY"] as const;
const originalEnvironment = Object.fromEntries(environmentKeys.map((key) => [key, process.env[key]]));

function queryResult(data: unknown, error: unknown = null) {
  return { data, error };
}

function mockClient(results: Record<string, ReturnType<typeof queryResult>>) {
  return {
    rpc: vi.fn((functionName: string) => Promise.resolve(results[functionName] ?? queryResult([]))),
    from: vi.fn((table: string) => {
      const result = results[table] ?? queryResult([]);
      const query = {
        select: vi.fn(() => query),
        eq: vi.fn(() => query),
        order: vi.fn(() => query),
        in: vi.fn(() => query),
        not: vi.fn(() => query),
        then: (resolve: (value: unknown) => unknown, reject: (reason: unknown) => unknown) => Promise.resolve(result).then(resolve, reject),
      };
      return query;
    }),
  };
}

function setDemoMode() {
  Reflect.set(process.env, "NODE_ENV", "development");
  process.env.DEMO_MODE = "true";
  delete process.env.NEXT_PUBLIC_SUPABASE_URL;
  delete process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
}

function setSupabaseMode() {
  Reflect.set(process.env, "NODE_ENV", "production");
  delete process.env.DEMO_MODE;
  process.env.NEXT_PUBLIC_SUPABASE_URL = "http://127.0.0.1:56201";
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = "test-publishable-key";
}

function catalogueResults() {
  const reference = demoProducts[0]!;
  return {
    products: queryResult([{
      id: reference.id, slug: reference.slug, name: reference.name, brand: reference.brand,
      summary: reference.summary, image_url: reference.image, image_alt: reference.imageAlt, is_published: true,
    }]),
    categories: queryResult([{ id: "cat-components", slug: "componentes", is_active: true }]),
    product_categories: queryResult([{ product_id: reference.id, category_id: "cat-components" }]),
    product_variants: queryResult([{
      id: "00000000-0000-4000-8000-000000000001", product_id: reference.id, sku: reference.sku, title: "Estándar",
      attributes: {
        pc_builder: { category: "cpu", socket: "AM5", memory_generations: ["DDR5"], estimated_power_w: 65, integrated_graphics: true },
        nodria_store: { mode: "academic_demo", model_number: reference.modelNumber },
      },
      current_price: reference.price.toFixed(2), currency: "EUR", is_active: true,
    }]),
    get_public_catalog_availability: queryResult([{ variant_id: "00000000-0000-4000-8000-000000000001", available_quantity: 10 }]),
  };
}

describe("PC Builder catalogue loading boundary", () => {
  beforeEach(() => {
    vi.resetModules();
    supabaseMock.createClient.mockReset();
    setDemoMode();
  });

  afterAll(() => {
    for (const key of environmentKeys) {
      const value = originalEnvironment[key];
      if (value === undefined) delete process.env[key];
      else Reflect.set(process.env, key, value);
    }
  });

  it("loads NODRIA's models, photos, prices, and compatibility in local demo mode", async () => {
    const { getPcBuilderCatalog } = await import("@/lib/pc-builder/catalog");
    const result = await getPcBuilderCatalog();
    expect(result.source).toBe("demo");
    expect(result.components).toHaveLength(64);
    expect(result.omittedVariants).toBe(0);
    expect(new Set(result.components.map(({ category }) => category)).size).toBe(8);
    expect(result.components.every((component) => {
      const imageUrl = component.imageUrl ?? "";
      if (!imageUrl.startsWith("/images/pc-builder/")) return false;
      const imagePath = join(process.cwd(), "public", imageUrl.slice(1));
      if (!existsSync(imagePath)) return false;
      const image = readFileSync(imagePath);
      return image.length > 1_000 && image[0] === 0xff && image[1] === 0xd8;
    })).toBe(true);
    expect(result.components.every((component) => component.priceEur > 0 && component.modelNumber)).toBe(true);
    expect(supabaseMock.createClient).not.toHaveBeenCalled();
  });

  it("loads sellable options by real variant ID from the public catalogue", async () => {
    setSupabaseMode();
    const client = mockClient(catalogueResults());
    supabaseMock.createClient.mockReturnValue(client);
    const { getPcBuilderCatalog } = await import("@/lib/pc-builder/catalog");
    const result = await getPcBuilderCatalog();
    expect(result.source).toBe("supabase");
    if (result.source !== "supabase") throw new Error("Expected the connected catalogue.");
    expect(result.components).toHaveLength(1);
    expect(result.components[0]).toMatchObject({ variantId: "00000000-0000-4000-8000-000000000001", productId: demoProducts[0]!.id, priceEur: demoProducts[0]!.price, stock: 10 });
    expect(client.rpc).toHaveBeenCalledWith("get_public_catalog_availability");
    expect(client.from.mock.calls.some(([table]) => table === "inventory")).toBe(false);
    expect(supabaseMock.createClient).toHaveBeenCalledWith("http://127.0.0.1:56201", "test-publishable-key", expect.any(Object));
  });

  it("loads authorized PC Builder components even when their product has is_published = false", async () => {
    setSupabaseMode();
    const reference = demoProducts[0]!;
    supabaseMock.createClient.mockReturnValue(mockClient({
      product_variants: queryResult([{
        id: "00000000-0000-4000-8000-000000000001", product_id: reference.id, sku: reference.sku, title: "Estándar",
        attributes: {
          pc_builder: { category: "cpu", socket: "AM5", memory_generations: ["DDR5"], estimated_power_w: 65, integrated_graphics: true },
          nodria_store: { mode: "academic_demo", model_number: reference.modelNumber },
        },
        current_price: reference.price.toFixed(2), currency: "EUR", is_active: true,
      }]),
      products: queryResult([{
        id: reference.id, slug: reference.slug, name: reference.name, brand: reference.brand,
        summary: reference.summary, image_url: reference.image, image_alt: reference.imageAlt, is_published: false,
      }]),
      get_public_catalog_availability: queryResult([{ variant_id: "00000000-0000-4000-8000-000000000001", available_quantity: 5 }]),
    }));
    const { getPcBuilderCatalog } = await import("@/lib/pc-builder/catalog");
    const result = await getPcBuilderCatalog();
    expect(result.source).toBe("supabase");
    if (result.source !== "supabase") throw new Error("Expected the connected catalogue.");
    expect(result.components).toHaveLength(1);
    expect(result.components[0]).toMatchObject({
      variantId: "00000000-0000-4000-8000-000000000001",
      productId: reference.id,
      stock: 5,
    });
  });

  it("returns an explicit error instead of substituting demo fixtures when the connected catalogue fails", async () => {
    setSupabaseMode();
    supabaseMock.createClient.mockReturnValue(mockClient({
      product_variants: queryResult(null, { message: "database unavailable" }),
      products: queryResult(null, { message: "database unavailable" }),
    }));
    const { getPcBuilderCatalog } = await import("@/lib/pc-builder/catalog");
    await expect(getPcBuilderCatalog()).resolves.toMatchObject({ source: "error", components: [] });
  });
});
