import "server-only";

import { createClient } from "@supabase/supabase-js";
import { getServerDataMode } from "@/lib/server/data-mode";
import { getSupabaseCredentials } from "@/lib/supabase/config";
import { mapPcBuilderRows, type PcBuilderCatalogRows, type PcBuilderVariantRow } from "./catalog-mapping";
import { getVerifiedReferenceBuilderCatalog } from "./reference-catalog";
import type { PcBuilderCatalog } from "./types";

const CATALOG_ERROR = "No se pudieron cargar las piezas del configurador. Inténtalo de nuevo.";

async function readPcBuilderCatalog(): Promise<PcBuilderCatalog> {
  const credentials = getSupabaseCredentials();
  if (!credentials) return { source: "error", components: [], omittedVariants: 0, message: CATALOG_ERROR };

  try {
    // Authorized PC Builder components are read with the publishable key under public RLS.
    const client = createClient(credentials.url, credentials.key, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    });

    // 1. Fetch active variants that possess the pc_builder configuration contract
    const variantsResult = await client
      .from("product_variants")
      .select("id,product_id,sku,title,attributes,current_price,currency,is_active")
      .not("attributes->pc_builder", "is", null)
      .eq("is_active", true);

    if (variantsResult.error) throw variantsResult.error;

    const variants = (variantsResult.data ?? []) as PcBuilderVariantRow[];
    if (variants.length === 0) return { source: "supabase", components: [], omittedVariants: 0 };

    const productIds = [...new Set(variants.map(({ product_id }) => product_id))];

    // 2. Query matching products and public aggregate availability in parallel.
    // The browser-facing key must never read warehouse inventory rows directly.
    const [productsResult, availabilityResult] = await Promise.all([
      client.from("products")
        .select("id,slug,name,brand,summary,image_url,image_alt,is_published")
        .in("id", productIds)
        .order("name"),
      client.rpc("get_public_catalog_availability"),
    ]);

    if (productsResult.error) throw productsResult.error;
    if (availabilityResult.error) throw availabilityResult.error;

    const availability = (availabilityResult.data ?? []) as Array<{ variant_id: string; available_quantity: number }>;
    const stockByVariantId = new Map(availability.map(({ variant_id, available_quantity }) => [variant_id, Math.max(0, available_quantity)]));

    const variantsWithStock: PcBuilderVariantRow[] = variants.map((variant) => {
      return { ...variant, stock: stockByVariantId.get(variant.id) ?? 0 };
    });

    const products = (productsResult.data ?? []) as PcBuilderCatalogRows["products"];

    const mapped = mapPcBuilderRows({
      products,
      variants: variantsWithStock,
    });

    return { source: "supabase", ...mapped };
  } catch {
    return { source: "error", components: [], omittedVariants: 0, message: CATALOG_ERROR };
  }
}

export async function getPcBuilderCatalog(): Promise<PcBuilderCatalog> {
  const mode = getServerDataMode();
  if (mode === "local-demo") {
    // Show the same NODRIA product catalog as Supabase in local development.
    return { source: "demo", ...getVerifiedReferenceBuilderCatalog() };
  }
  if (mode === "unavailable") {
    return { source: "error", components: [], omittedVariants: 0, message: CATALOG_ERROR };
  }
  return readPcBuilderCatalog();
}
