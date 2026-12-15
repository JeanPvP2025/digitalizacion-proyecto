import referenceCatalog from "./verified-reference-products.json";

const localImages = new Map(referenceCatalog.products.map((product) => [
  product.imageUrl,
  `/images/pc-builder/${product.id}.jpg`,
]));

/** Resolve only exact reference photos to their bundled copies. */
export function resolveLocalProductImage(imageUrl: string | null | undefined): string | undefined {
  if (!imageUrl) return undefined;
  if (imageUrl.startsWith("/") && !imageUrl.startsWith("//")) return imageUrl;
  return localImages.get(imageUrl);
}
