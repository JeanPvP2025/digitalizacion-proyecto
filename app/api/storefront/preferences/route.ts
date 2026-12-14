import { NextResponse } from "next/server";
import { z } from "zod";
import { consumeRateLimit } from "@/lib/server/rate-limit";
import { hasSameOrigin } from "@/lib/server/same-origin";
import { readLimitedBody } from "@/lib/server/read-limited-body";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const productIdSchema = z.string().trim().min(1).max(160).refine((value) => !/[\u0000-\u001f\u007f]/.test(value));
const searchTermSchema = z.string().trim().min(1).max(80).refine((value) => !/[\u0000-\u001f\u007f]/.test(value));
const selectionSchema = z.object({
  cpu: z.string().min(1).max(160).nullable(),
  motherboard: z.string().min(1).max(160).nullable(),
  memory: z.string().min(1).max(160).nullable(),
  case: z.string().min(1).max(160).nullable(),
  gpu: z.string().min(1).max(160).nullable(),
  psu: z.string().min(1).max(160).nullable(),
  storage: z.string().min(1).max(160).nullable(),
  cooler: z.string().min(1).max(160).nullable(),
}).strict();
const savedBuildSchema = z.object({
  id: z.string().regex(/^[A-Za-z0-9][A-Za-z0-9._-]{0,79}$/),
  name: z.string().trim().min(1).max(60),
  savedAt: z.string().min(10).max(40).refine((value) => Number.isFinite(Date.parse(value))),
  selection: selectionSchema,
}).strict();
const preferencesSchema = z.object({
  favorites: z.array(productIdSchema).max(500),
  compareProductIds: z.array(productIdSchema).max(4),
  recentSearches: z.array(searchTermSchema).max(5),
  savedBuilds: z.array(savedBuildSchema).max(10),
}).strict();
const mutationSchema = z.discriminatedUnion("operation", [
  z.object({ operation: z.literal("favorite.add"), productId: productIdSchema }).strict(),
  z.object({ operation: z.literal("favorite.remove"), productId: productIdSchema }).strict(),
  z.object({ operation: z.literal("compare.add"), productId: productIdSchema }).strict(),
  z.object({ operation: z.literal("compare.remove"), productId: productIdSchema }).strict(),
  z.object({ operation: z.literal("compare.clear") }).strict(),
  z.object({ operation: z.literal("search.add"), term: searchTermSchema }).strict(),
  z.object({ operation: z.literal("search.clear") }).strict(),
  z.object({ operation: z.literal("build.upsert"), build: savedBuildSchema }).strict(),
  z.object({ operation: z.literal("build.remove"), id: z.string().regex(/^[A-Za-z0-9][A-Za-z0-9._-]{0,79}$/) }).strict(),
  z.object({ operation: z.literal("merge"), state: preferencesSchema }).strict(),
]);

const privateHeaders = { "Cache-Control": "no-store, private", Vary: "Cookie" };

function errorResponse(message: string, status: number) {
  return NextResponse.json({ error: message }, { status, headers: privateHeaders });
}

function invalidRpcResponse(code: string | undefined) {
  const status = code === "28000" ? 401 : code === "P0002" ? 409 : code === "22023" ? 400 : 503;
  const message = status === 401
    ? "Inicia sesión para guardar tus preferencias entre dispositivos."
    : status === 409
      ? "El producto ya no está disponible en el catálogo."
      : status === 400
        ? "La preferencia no cumple los límites permitidos."
        : "No se pudieron guardar tus preferencias.";
  return errorResponse(message, status);
}

async function authenticatedClient() {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { mode: "browser" } as const;
  const { data, error } = await supabase.auth.getUser();
  if (error && error.name !== "AuthSessionMissingError") {
    return { mode: "error", response: errorResponse("No se pudo validar la sesión.", 503) } as const;
  }
  if (!data.user) return { mode: "browser" } as const;
  return { mode: "authenticated", supabase, user: data.user } as const;
}

export async function GET() {
  const auth = await authenticatedClient();
  if (auth.mode === "browser") return NextResponse.json({ mode: "browser" }, { headers: privateHeaders });
  if (auth.mode === "error") return auth.response;
  if (!consumeRateLimit(`store-preferences-read:${auth.user.id}`, 240, 60_000)) {
    return errorResponse("Espera un minuto antes de volver a sincronizar tus preferencias.", 429);
  }

  const { data, error } = await auth.supabase.rpc("get_my_store_preferences");
  if (error) {
    console.error("NODRIA account preferences read failed", { code: error.code ?? "unknown" });
    return errorResponse("No se pudieron cargar tus preferencias.", 503);
  }
  const parsed = preferencesSchema.safeParse(data);
  if (!parsed.success) {
    console.error("NODRIA account preferences returned an invalid shape");
    return errorResponse("No se pudieron validar tus preferencias.", 503);
  }
  return NextResponse.json({ mode: "shared", owner: auth.user.id, state: parsed.data }, { headers: privateHeaders });
}

export async function POST(request: Request) {
  if (!hasSameOrigin(request)) return errorResponse("Origen de solicitud no válido.", 403);

  const limitedBody = await readLimitedBody(request, 65_536);
  if (!limitedBody.ok) return errorResponse(limitedBody.reason === "too-large" ? "La solicitud supera el tamaño permitido." : "El cuerpo JSON no es válido.", limitedBody.reason === "too-large" ? 413 : 400);
  let parsedBody: unknown;
  try { parsedBody = JSON.parse(limitedBody.text); }
  catch { return errorResponse("El cuerpo JSON no es válido.", 400); }
  const parsed = mutationSchema.safeParse(parsedBody);
  if (!parsed.success) return errorResponse("La operación de preferencias no es válida.", 400);

  const auth = await authenticatedClient();
  if (auth.mode === "browser") return errorResponse("Inicia sesión para guardar tus preferencias entre dispositivos.", 401);
  if (auth.mode === "error") return auth.response;
  if (!consumeRateLimit(`store-preferences-write:${auth.user.id}`, 120, 60_000)) {
    return errorResponse("Has realizado demasiados cambios. Espera un minuto y vuelve a intentarlo.", 429);
  }

  const operation = parsed.data.operation;
  const payload = operation === "merge"
    ? parsed.data.state
    : Object.fromEntries(Object.entries(parsed.data).filter(([key]) => key !== "operation"));
  const { data, error } = await auth.supabase.rpc("mutate_my_store_preferences", {
    p_operation: operation,
    p_payload: payload,
  });
  if (error) {
    console.error("NODRIA account preferences mutation failed", { code: error.code ?? "unknown" });
    return invalidRpcResponse(error.code);
  }
  const state = preferencesSchema.safeParse(data);
  if (!state.success) {
    console.error("NODRIA account preferences mutation returned an invalid shape");
    return errorResponse("No se pudieron validar tus preferencias guardadas.", 503);
  }
  return NextResponse.json({ mode: "shared", owner: auth.user.id, state: state.data }, { headers: privateHeaders });
}
