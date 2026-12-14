import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { ACCOUNT_FILES_BUCKET, MAX_ACCOUNT_FILE_BYTES } from "@/lib/files/policy";
import { consumeRateLimit } from "@/lib/server/rate-limit";
import { getRuntimeMode } from "@/lib/runtime/mode";
import { createSupabaseServiceClient } from "@/lib/supabase/service-client";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const contentTypes = ["image/jpeg", "image/png", "image/webp", "application/pdf", "text/plain", "text/csv"] as const;
const fileSchema = z.object({
  id: z.uuid(),
  file_name: z.string().min(1).max(180),
  content_type: z.enum(contentTypes),
  byte_size: z.number().int().min(1).max(MAX_ACCOUNT_FILE_BYTES),
  sha256: z.string().regex(/^[0-9a-f]{64}$/),
  created_at: z.string().min(10).max(50),
  content_base64: z.string().optional(),
  storage_key: z.string().max(80).optional(),
});

function errorResponse(message: string, status: number) {
  return NextResponse.json({ error: message }, {
    status,
    headers: { "Cache-Control": "no-store, private", Vary: "Cookie", "X-Content-Type-Options": "nosniff" },
  });
}

function contentDisposition(name: string, inline: boolean) {
  const ascii = name.replace(/[^\x20-\x7e]/g, "_").replace(/["\\;]/g, "_");
  const encoded = encodeURIComponent(name).replace(/[!'()*]/g, (character) => `%${character.charCodeAt(0).toString(16).toUpperCase()}`);
  return `${inline ? "inline" : "attachment"}; filename="${ascii}"; filename*=UTF-8''${encoded}`;
}

export async function GET(request: Request, context: { params: Promise<{ fileId: string }> }): Promise<NextResponse> {
  const { fileId } = await context.params;
  if (!z.uuid().safeParse(fileId).success) return errorResponse("No se encontró el archivo solicitado.", 404);
  const url = new URL(request.url);
  const previewValue = url.searchParams.get("preview");
  if (previewValue !== null && previewValue !== "1") return errorResponse("La vista previa no es válida.", 400);
  const preview = previewValue === "1";

  const supabase = await createSupabaseServerClient();
  if (!supabase) return errorResponse("El almacenamiento de cuenta no está configurado.", 503);
  const { data: authData, error: authError } = await supabase.auth.getUser();
  if (authError && authError.name !== "AuthSessionMissingError") return errorResponse("No se pudo validar la sesión.", 503);
  if (!authData.user) return errorResponse("Inicia sesión para consultar tus archivos.", 401);
  if (!consumeRateLimit(`account-files-download:${authData.user.id}`, 120, 60_000)) {
    return errorResponse("Espera un minuto antes de volver a descargar archivos.", 429);
  }

  const mode = getRuntimeMode();
  const { data, error } = mode === "lan" || mode === "local"
    ? await supabase.rpc("get_my_local_account_file", { p_id: fileId })
    : mode === "online"
      ? await supabase.rpc("get_my_remote_account_file", { p_id: fileId })
      : { data: null, error: { code: "MODE_UNAVAILABLE" } };
  if (error) {
    console.error("NODRIA account file metadata read failed", { code: error.code ?? "unknown" });
    return errorResponse("No se pudo consultar el archivo solicitado.", 503);
  }
  const parsed = fileSchema.safeParse(data);
  if (!parsed.success || parsed.data.id !== fileId) return errorResponse("No se encontró el archivo solicitado.", 404);
  const file = parsed.data;
  if (preview && file.content_type !== "application/pdf" && !file.content_type.startsWith("image/")) {
    return errorResponse("Este tipo de archivo no admite vista previa.", 415);
  }

  let bytes: Buffer;
  if (mode === "lan" || mode === "local") {
    if (!file.content_base64) return errorResponse("El contenido del archivo no está disponible.", 503);
    bytes = Buffer.from(file.content_base64, "base64");
  } else {
    if (!file.storage_key || file.storage_key !== `${authData.user.id}/${fileId}`) {
      return errorResponse("La referencia del archivo no es válida.", 503);
    }
    const storage = createSupabaseServiceClient();
    if (!storage) return errorResponse("El almacenamiento online requiere una credencial de servidor configurada.", 503);
    const result = await storage.storage.from(ACCOUNT_FILES_BUCKET).download(file.storage_key);
    if (result.error || !result.data) {
      console.error("NODRIA remote account file download failed", { status: result.error?.statusCode ?? "unknown" });
      return errorResponse("No se pudo descargar el archivo del almacenamiento privado.", 503);
    }
    bytes = Buffer.from(await result.data.arrayBuffer());
  }

  const actualHash = createHash("sha256").update(bytes).digest("hex");
  if (bytes.byteLength !== file.byte_size || bytes.byteLength > MAX_ACCOUNT_FILE_BYTES || actualHash !== file.sha256) {
    console.error("NODRIA account file integrity check failed", { id: fileId });
    return errorResponse("La integridad del archivo no coincide con su registro.", 503);
  }

  const headers = new Headers({
    "Cache-Control": "no-store, private",
    "Content-Disposition": contentDisposition(file.file_name, preview),
    "Content-Length": String(bytes.byteLength),
    "Content-Type": file.content_type,
    "Referrer-Policy": "no-referrer",
    "Vary": "Cookie",
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "SAMEORIGIN",
  });
  if (preview) headers.set("Content-Security-Policy", "sandbox; default-src 'none'; frame-ancestors 'self'");
  const body = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
  return new NextResponse(body, { status: 200, headers });
}
