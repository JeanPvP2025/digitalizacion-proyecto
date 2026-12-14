import { NextResponse } from "next/server";
import { z } from "zod";
import { consumeRateLimit } from "@/lib/server/rate-limit";
import { hasSameOrigin } from "@/lib/server/same-origin";
import { readLimitedBody } from "@/lib/server/read-limited-body";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const identitySchema = z.union([
  z.object({ variantId: z.uuid() }).strict(),
  z.object({ productId: z.string().min(1).max(160) }).strict(),
]);
const cartItemSchema = z.intersection(identitySchema, z.object({ quantity: z.number().int().min(1).max(10) }));
const cartMutationSchema = z.discriminatedUnion("operation", [
  z.object({ operation: z.literal("add"), item: cartItemSchema }).strict(),
  z.object({ operation: z.literal("addMany"), items: z.array(cartItemSchema).min(1).max(64) }).strict(),
  z.object({ operation: z.literal("set"), item: z.intersection(identitySchema, z.object({ quantity: z.number().int().min(0).max(10) })) }).strict(),
  z.object({ operation: z.literal("remove"), item: identitySchema }).strict(),
  z.object({ operation: z.literal("clear") }).strict(),
  z.object({ operation: z.literal("merge"), items: z.array(cartItemSchema).max(64) }).strict(),
]);

const cartRowsSchema = z.array(z.object({
  quantity: z.number().int().min(1).max(50),
  variant_id: z.uuid(),
  product_variants: z.object({
    id: z.uuid(),
    product_id: z.string().min(1),
    sku: z.string().min(1),
    current_price: z.union([z.number(), z.string().regex(/^\d+(?:\.\d+)?$/)]),
    attributes: z.unknown(),
    products: z.object({
      id: z.string().min(1),
      slug: z.string().min(1),
      name: z.string().min(1),
      image_url: z.string().nullable(),
      image_alt: z.string(),
    }).strict(),
  }).strict(),
}).strict());

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isPcBuilder(attributes: unknown) {
  return isRecord(attributes) && isRecord(attributes.pc_builder);
}

function localImage(imageUrl: string | null, productId: string, isBuilder: boolean) {
  if (isBuilder) return `/images/pc-builder/${encodeURIComponent(productId)}.jpg`;
  if (imageUrl?.startsWith("/") && !imageUrl.startsWith("//")) return imageUrl;
  return undefined;
}

function identity(item: z.infer<typeof identitySchema>) {
  return "variantId" in item ? { variantId: item.variantId } : { productId: item.productId };
}

export async function GET() {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return NextResponse.json({ mode: "browser" }, { headers: { "Cache-Control": "no-store" } });

  const { data: authData, error: authError } = await supabase.auth.getUser();
  if (authError || !authData.user) {
    return NextResponse.json({ mode: "browser" }, { headers: { "Cache-Control": "no-store" } });
  }

  const { data: cart, error: cartError } = await supabase.from("carts")
    .select("id")
    .eq("user_id", authData.user.id)
    .eq("status", "active")
    .maybeSingle();
  if (cartError) {
    console.error("NODRIA shared cart read failed", { code: cartError.code ?? "unknown" });
    return NextResponse.json({ error: "No se pudo cargar el carrito compartido." }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
  if (!cart) {
    return NextResponse.json({ mode: "shared", owner: authData.user.id, lines: [] }, { headers: { "Cache-Control": "no-store" } });
  }

  const { data, error } = await supabase.from("cart_items")
    .select("quantity,variant_id,product_variants!inner(id,product_id,sku,current_price,attributes,products!inner(id,slug,name,image_url,image_alt))")
    .eq("cart_id", cart.id)
    .order("added_at", { ascending: true });
  if (error) {
    console.error("NODRIA shared cart lines read failed", { code: error.code ?? "unknown" });
    return NextResponse.json({ error: "No se pudo cargar el carrito compartido." }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }

  const parsed = cartRowsSchema.safeParse(data);
  if (!parsed.success) {
    console.error("NODRIA shared cart returned an invalid row shape");
    return NextResponse.json({ error: "No se pudo validar el carrito compartido." }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }

  const lines = parsed.data.map(({ quantity, product_variants: variant }) => {
    const builder = isPcBuilder(variant.attributes);
    const line = {
      id: builder ? `variant:${variant.id}` : variant.products.id,
      variantId: variant.id,
      name: variant.products.name,
      price: Number(variant.current_price),
      quantity: Math.min(10, quantity),
      type: builder ? "builder" as const : "product" as const,
      sku: variant.sku,
      slug: variant.products.slug,
      ...(localImage(variant.products.image_url, variant.product_id, builder)
        ? { image: localImage(variant.products.image_url, variant.product_id, builder)! }
        : {}),
    };
    return line;
  });

  return NextResponse.json({ mode: "shared", owner: authData.user.id, lines }, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: Request) {
  if (!hasSameOrigin(request)) {
    return NextResponse.json({ error: "Origen de solicitud no válido." }, { status: 403 });
  }

  const body = await readLimitedBody(request, 16_384);
  if (!body.ok) return NextResponse.json({ error: body.reason === "too-large" ? "La solicitud supera el tamaño permitido." : "El cuerpo JSON no es válido." }, { status: body.reason === "too-large" ? 413 : 400 });

  let json: unknown;
  try { json = JSON.parse(body.text); }
  catch { return NextResponse.json({ error: "El cuerpo JSON no es válido." }, { status: 400 }); }

  const parsed = cartMutationSchema.safeParse(json);
  if (!parsed.success) return NextResponse.json({ error: "La operación del carrito no es válida." }, { status: 400 });

  const supabase = await createSupabaseServerClient();
  if (!supabase) return NextResponse.json({ error: "El carrito compartido no está configurado." }, { status: 503 });
  const { data: authData, error: authError } = await supabase.auth.getUser();
  if (authError || !authData.user) return NextResponse.json({ error: "Inicia sesión para guardar el carrito entre dispositivos." }, { status: 401 });

  if (!consumeRateLimit(`cart:${authData.user.id}`, 120, 60_000)) {
    return NextResponse.json({ error: "Has realizado demasiados cambios. Espera un minuto y vuelve a intentarlo." }, { status: 429 });
  }

  let operation: z.infer<typeof cartMutationSchema>["operation"];
  let items: Array<{ variantId: string; quantity?: number } | { productId: string; quantity?: number }>;
  const mutation = parsed.data;
  if (mutation.operation === "clear") {
    operation = mutation.operation;
    items = [];
  } else if (mutation.operation === "merge" || mutation.operation === "addMany") {
    operation = mutation.operation;
    items = mutation.items.map((item) => ({ ...identity(item), quantity: item.quantity }));
  } else if (mutation.operation === "remove") {
    operation = mutation.operation;
    items = [identity(mutation.item)];
  } else {
    operation = mutation.operation;
    items = [{ ...identity(mutation.item), quantity: mutation.item.quantity }];
  }

  const { error } = await supabase.rpc("mutate_my_cart", { p_operation: operation, p_items: items });
  if (error) {
    const code = error.code ?? "unknown";
    console.error("NODRIA shared cart mutation failed", { code });
    const status = code === "28000" ? 401 : code === "22023" ? 400 : code === "P0002" ? 409 : 503;
    const message = status === 409
      ? "Uno de los productos ya no está disponible. Actualiza el carrito."
      : status === 401
        ? "Inicia sesión para guardar el carrito entre dispositivos."
        : status === 400
          ? "La cantidad o el contenido del carrito no es válido."
          : "No se pudo guardar el carrito compartido.";
    return NextResponse.json({ error: message }, { status });
  }

  return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
}
