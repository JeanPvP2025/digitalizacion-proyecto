import { createHash, randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { ACCOUNT_FILES_BUCKET, validateAccountFile, MAX_ACCOUNT_FILE_BYTES } from "@/lib/files/policy";
import { readLimitedBody, readLimitedBytes } from "@/lib/server/read-limited-body";
import { hasSameOrigin } from "@/lib/server/same-origin";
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
});

const privateHeaders = { "Cache-Control": "no-store, private", Vary: "Cookie" };

function errorResponse(message: string, status: number) {
  return NextResponse.json({ error: message }, { status, headers: privateHeaders });
}

async function authenticatedClient() {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, response: errorResponse("El almacenamiento de cuenta no está configurado.", 503) } as const;
  const { data, error } = await supabase.auth.getUser();
  if (error && error.name !== "AuthSessionMissingError") {
    return { ok: false, response: errorResponse("No se pudo validar la sesión.", 503) } as const;
  }
  if (!data.user) return { ok: false, response: errorResponse("Inicia sesión para gestionar tus archivos.", 401) } as const;
  return { ok: true, supabase, user: data.user } as const;
}

function parseUploadHeaders(request: Request) {
  const encodedName = request.headers.get("x-nodria-file-name") ?? "";
  const contentType = request.headers.get("x-nodria-content-type") ?? "";
  if (!encodedName || encodedName.length > 720) return null;
  try {
    return { fileName: decodeURIComponent(encodedName), contentType };
  } catch {
    return null;
  }
}

function rpcStatus(code: string | undefined) {
  if (code === "28000") return 401;
  if (code === "23505") return 409;
  if (code === "22023") return 400;
  return 503;
}

export async function GET(): Promise<NextResponse> {
  const auth = await authenticatedClient();
  if (!auth.ok) return auth.response;
  if (!consumeRateLimit(`account-files-list:${auth.user.id}`, 120, 60_000)) {
    return errorResponse("Espera un minuto antes de volver a cargar tus archivos.", 429);
  }
  const { data, error } = await auth.supabase.rpc("list_my_account_files");
  if (error) {
    console.error("NODRIA account files list failed", { code: error.code ?? "unknown" });
    return errorResponse("No se pudieron cargar tus archivos.", 503);
  }
  const parsed = z.array(fileSchema).max(100).safeParse(data);
  if (!parsed.success) {
    console.error("NODRIA account files list returned an invalid shape");
    return errorResponse("No se pudo validar la lista de archivos.", 503);
  }
  return NextResponse.json({ files: parsed.data }, { headers: privateHeaders });
}

export async function POST(request: Request): Promise<NextResponse> {
  if (!hasSameOrigin(request)) return errorResponse("Origen de solicitud no válido.", 403);
  if (request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/octet-stream") {
    return errorResponse("El formato de carga no es válido.", 415);
  }
  const uploadHeaders = parseUploadHeaders(request);
  if (!uploadHeaders) return errorResponse("El nombre del archivo no es válido.", 400);

  const auth = await authenticatedClient();
  if (!auth.ok) return auth.response;
  if (!consumeRateLimit(`account-files-upload:${auth.user.id}`, 10, 60_000)) {
    return errorResponse("Has alcanzado el límite temporal de cargas. Inténtalo más tarde.", 429);
  }

  const body = await readLimitedBytes(request, MAX_ACCOUNT_FILE_BYTES);
  if (!body.ok) return errorResponse(
    body.reason === "too-large" ? "El archivo supera el límite de 5 MiB." : "No se pudo leer el archivo.",
    body.reason === "too-large" ? 413 : 400,
  );
  const validation = validateAccountFile(uploadHeaders.fileName, uploadHeaders.contentType, body.bytes);
  if (!validation.ok) {
    const message = validation.reason === "file_too_large" ? "El archivo supera el límite de 5 MiB."
      : validation.reason === "file_type_not_allowed" ? "Solo se admiten imágenes JPEG, PNG o WebP, documentos PDF y archivos TXT o CSV."
        : validation.reason === "file_name_invalid" ? "El nombre del archivo contiene caracteres no permitidos."
          : "El contenido no coincide con el tipo de archivo declarado.";
    return errorResponse(message, validation.reason === "file_too_large" ? 413 : 400);
  }

  const id = randomUUID();
  const sha256 = createHash("sha256").update(body.bytes).digest("hex");
  const mode = getRuntimeMode();
  if (mode === "lan" || mode === "local") {
    const { data, error } = await auth.supabase.rpc("store_my_local_account_file", {
      p_id: id,
      p_file_name: validation.name,
      p_content_type: validation.contentType,
      p_content_base64: Buffer.from(body.bytes).toString("base64"),
      p_sha256: sha256,
    });
    if (error) {
      const status = rpcStatus(error.code);
      console.error("NODRIA local account file store failed", { code: error.code ?? "unknown" });
      return errorResponse(status === 400 ? "Se ha alcanzado el espacio permitido o los datos no son válidos." : "No se pudo guardar el archivo.", status);
    }
    const parsed = fileSchema.safeParse(data);
    if (!parsed.success) return errorResponse("No se pudo validar el archivo guardado.", 503);
    return NextResponse.json({ file: parsed.data }, { status: 201, headers: privateHeaders });
  }

  if (mode !== "online") return errorResponse("El modo de almacenamiento no está disponible.", 503);
  const storage = createSupabaseServiceClient();
  if (!storage) return errorResponse("El almacenamiento online requiere una credencial de servidor configurada.", 503);

  const storageKey = `${auth.user.id}/${id}`;
  const fileBody = body.bytes.buffer.slice(
    body.bytes.byteOffset,
    body.bytes.byteOffset + body.bytes.byteLength,
  ) as ArrayBuffer;
  const uploaded = await storage.storage.from(ACCOUNT_FILES_BUCKET).upload(storageKey, fileBody, {
    cacheControl: "0",
    contentType: validation.contentType,
    upsert: false,
  });
  if (uploaded.error) {
    console.error("NODRIA remote account file upload failed", { status: uploaded.error.statusCode ?? "unknown" });
    return errorResponse("No se pudo cargar el archivo en el almacenamiento privado.", 503);
  }

  const { data, error } = await auth.supabase.rpc("register_my_remote_account_file", {
    p_id: id,
    p_file_name: validation.name,
    p_content_type: validation.contentType,
    p_byte_size: body.bytes.byteLength,
    p_sha256: sha256,
  });
  if (error) {
    const cleanup = await storage.storage.from(ACCOUNT_FILES_BUCKET).remove([storageKey]);
    if (cleanup.error) console.error("NODRIA remote account file cleanup failed", { status: cleanup.error.statusCode ?? "unknown" });
    const status = rpcStatus(error.code);
    console.error("NODRIA remote account file registration failed", { code: error.code ?? "unknown" });
    return errorResponse(status === 400 ? "Se ha alcanzado el espacio permitido o los datos no son válidos." : "No se pudo registrar el archivo.", status);
  }
  const parsed = fileSchema.safeParse(data);
  if (!parsed.success) {
    const cleanup = await storage.storage.from(ACCOUNT_FILES_BUCKET).remove([storageKey]);
    if (cleanup.error) console.error("NODRIA remote account file cleanup failed", { status: cleanup.error.statusCode ?? "unknown" });
    return errorResponse("No se pudo validar el archivo guardado.", 503);
  }
  return NextResponse.json({ file: parsed.data }, { status: 201, headers: privateHeaders });
}

export async function DELETE(request: Request): Promise<NextResponse> {
  if (!hasSameOrigin(request)) return errorResponse("Origen de solicitud no válido.", 403);
  const body = await readLimitedBody(request, 1_024);
  if (!body.ok) return errorResponse("La solicitud de eliminación no es válida.", body.reason === "too-large" ? 413 : 400);
  let json: unknown;
  try { json = JSON.parse(body.text); } catch { return errorResponse("La solicitud de eliminación no es válida.", 400); }
  const parsedBody = z.object({ id: z.uuid() }).strict().safeParse(json);
  if (!parsedBody.success) return errorResponse("El identificador del archivo no es válido.", 400);

  const auth = await authenticatedClient();
  if (!auth.ok) return auth.response;
  if (!consumeRateLimit(`account-files-delete:${auth.user.id}`, 30, 60_000)) {
    return errorResponse("Has alcanzado el límite temporal de eliminaciones.", 429);
  }

  const mode = getRuntimeMode();
  if (mode === "lan" || mode === "local") {
    const { data, error } = await auth.supabase.rpc("delete_my_local_account_file", { p_id: parsedBody.data.id });
    if (error) {
      console.error("NODRIA local account file delete failed", { code: error.code ?? "unknown" });
      return errorResponse("No se pudo eliminar el archivo.", rpcStatus(error.code));
    }
    if (data !== true) return errorResponse("No se encontró el archivo solicitado.", 404);
    return new NextResponse(null, { status: 204, headers: privateHeaders });
  }

  if (mode !== "online") return errorResponse("El modo de almacenamiento no está disponible.", 503);
  const storage = createSupabaseServiceClient();
  if (!storage) return errorResponse("El almacenamiento online requiere una credencial de servidor configurada.", 503);
  const { data: metadata, error: metadataError } = await auth.supabase.rpc("get_my_remote_account_file", { p_id: parsedBody.data.id });
  if (metadataError) {
    console.error("NODRIA remote account file lookup failed", { code: metadataError.code ?? "unknown" });
    return errorResponse("No se pudo validar el archivo solicitado.", 503);
  }
  const parsedMetadata = z.object({ id: z.uuid(), storage_key: z.string().min(1).max(80) }).strict().safeParse(metadata);
  if (!parsedMetadata.success) return errorResponse("No se encontró el archivo solicitado.", 404);
  const expectedKey = `${auth.user.id}/${parsedBody.data.id}`;
  if (parsedMetadata.data.storage_key !== expectedKey) return errorResponse("No se encontró el archivo solicitado.", 404);

  const removed = await storage.storage.from(ACCOUNT_FILES_BUCKET).remove([expectedKey]);
  const statusCode = removed.error && "statusCode" in removed.error ? String(removed.error.statusCode) : "";
  if (removed.error && statusCode !== "404") {
    console.error("NODRIA remote account file delete failed", { status: statusCode || "unknown" });
    return errorResponse("No se pudo eliminar el archivo del almacenamiento privado.", 503);
  }
  const { data, error } = await auth.supabase.rpc("delete_my_remote_account_file", { p_id: parsedBody.data.id });
  if (error) {
    console.error("NODRIA remote account file metadata delete failed", { code: error.code ?? "unknown" });
    return errorResponse("El archivo se retiró del almacenamiento, pero no se pudo finalizar su registro. Repite la operación.", 503);
  }
  if (data !== true) return errorResponse("No se encontró el archivo solicitado.", 404);
  return new NextResponse(null, { status: 204, headers: privateHeaders });
}
