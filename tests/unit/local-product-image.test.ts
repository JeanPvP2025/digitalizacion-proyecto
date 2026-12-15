import { existsSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import referenceCatalog from "@/lib/catalog-data/verified-reference-products.json";
import { resolveLocalProductImage } from "@/lib/catalog-data/local-product-image";

describe("local product images", () => {
  it("resolves every reference photo to its bundled file", () => {
    for (const product of referenceCatalog.products) {
      const path = resolveLocalProductImage(product.imageUrl);
      expect(path).toBe(`/images/pc-builder/${product.id}.jpg`);
      expect(existsSync(join(process.cwd(), "public", path!))).toBe(true);
    }
  });

  it("preserves local paths without treating other hosts as bundled photos", () => {
    expect(resolveLocalProductImage("/images/products/example.jpg")).toBe("/images/products/example.jpg");
    expect(resolveLocalProductImage("//example.com/image.jpg")).toBeUndefined();
    expect(resolveLocalProductImage("https://example.com/image.jpg")).toBeUndefined();
    expect(resolveLocalProductImage(null)).toBeUndefined();
  });
});
