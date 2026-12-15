import "server-only";
import { NextRequest, NextResponse } from "next/server";
import { getRuntimeMode } from "@/lib/runtime/mode";
import { hasSameOrigin } from "@/lib/server/same-origin";
import {
  callPortableAuthRpc,
  checkPortableDatabaseHealth,
  createPortableAnonToken,
  createPortableAuthSession,
  getPortableJwtSecretForVerification,
  parsePortableAuthUser,
  rotatePortableAuthSession,
  verifyPortableJwt,
  type LocalAuthClaims,
  type LocalAuthUser,
} from "@/lib/supabase/portable-auth";
type RouteContext = { params: Promise<{ path: string[] }> };
type ParsedJson =
  | { ok: true; value: Record<string, unknown> }
  | { ok: false; status: 400 | 413 };
type BodySource = { headers: Headers; body: ReadableStream<Uint8Array> | null };
const MAX_AUTH_BODY_BYTES = 16 * 1024;
const MAX_REST_BODY_BYTES = 1024 * 1024;
const MAX_LOCAL_FILE_RPC_BODY_BYTES = 7_100_000;
const MAX_REST_RESPONSE_BYTES = 8 * 1024 * 1024;
const SERVER_ONLY_RPC_ALLOWLIST = new Set([
  "resolve_demo_payment",
  "start_order_picking",
  "pack_order",
  "dispatch_order",
  "confirm_order_delivery",
]);
function errorResponse(error: string, status: number): NextResponse {
  return NextResponse.json({ error }, { status, headers: { "cache-control": "no-store" } });
}
function isLoopback(hostname: string): boolean {
  const value = hostname.toLowerCase().replace(/^\[|\]$/g, "");
  return value === "127.0.0.1" || value === "::1" || value === "localhost";
}
function hasAllowedHost(request: NextRequest): boolean {
  const url = new URL(request.url);
  const host = request.headers.get("host")?.trim().toLowerCase();
  if (!host || host.length > 255) return false;
  let parsedHost: URL;
  try {
    parsedHost = new URL(`${url.protocol}//${host}`);
  } catch {
    return false;
  }
  if (parsedHost.host.toLowerCase() !== host || parsedHost.username || parsedHost.password
    || parsedHost.pathname !== "/" || parsedHost.search || parsedHost.hash) return false;
  const allowlist = (process.env.NODRIA_ALLOWED_HOSTS ?? "")
    .split(",").map((item) => item.trim().toLowerCase()).filter(Boolean);
  return allowlist.length ? allowlist.includes(host) : isLoopback(parsedHost.hostname);
}
function hasUnsafeOrigin(request: NextRequest): boolean {
  const origin = request.headers.get("origin");
  if (origin) {
    return !hasSameOrigin(request);
  }
  return request.headers.get("sec-fetch-site")?.toLowerCase() === "cross-site";
}
async function readBoundedBody(request: BodySource, limit: number): Promise<Buffer | null> {
  const lengthHeader = request.headers.get("content-length");
  if (lengthHeader !== null) {
    const length = Number(lengthHeader);
    if (!Number.isSafeInteger(length) || length < 0 || length > limit) return null;
  }
  if (!request.body) return Buffer.alloc(0);
  const reader = request.body.getReader();
  const chunks: Buffer[] = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > limit) {
        await reader.cancel();
        return null;
      }
      chunks.push(Buffer.from(value));
    }
  } catch {
    return null;
  } finally {
    reader.releaseLock();
  }
  return Buffer.concat(chunks, size);
}
async function readJson(request: Request, limit: number): Promise<ParsedJson> {
  const bytes = await readBoundedBody(request, limit);
  if (!bytes) return { ok: false, status: 413 };
  try {
    const value: unknown = JSON.parse(bytes.toString("utf8"));
    if (!value || typeof value !== "object" || Array.isArray(value)) return { ok: false, status: 400 };
    return { ok: true, value: value as Record<string, unknown> };
  } catch {
    return { ok: false, status: 400 };
  }
}
function isJsonRequest(request: Request): boolean {
  return request.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase() === "application/json";
}
function hasPublishableKey(request: Request): boolean {
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim();
  return Boolean(key && request.headers.get("apikey") === key);
}
function getPostgrestUrl(): URL | null {
  try {
    const value = process.env.POSTGREST_INTERNAL_URL?.trim();
    if (!value) return null;
    const url = new URL(value);
    const host = url.hostname.toLowerCase().replace(/^\[|\]$/g, "");
    if (url.protocol !== "http:" || !["127.0.0.1", "::1", "localhost"].includes(host)
      || !url.port || Number(url.port) < 1024 || Number(url.port) > 65535
      || url.username || url.password || url.pathname !== "/" || url.search || url.hash) return null;
    return url;
  } catch {
    return null;
  }
}
function bearerToken(request: Request): string | null | undefined {
  const header = request.headers.get("authorization");
  if (!header) return null;
  const match = /^Bearer ([^\s]+)$/i.exec(header);
  return match ? match[1] : undefined;
}
function verifiedClaims(token: string): LocalAuthClaims | null {
  const secret = getPortableJwtSecretForVerification();
  return secret ? verifyPortableJwt(token, secret) : null;
}
function isUserClaims(claims: LocalAuthClaims | null): claims is LocalAuthClaims & {
  role: "authenticated";
  sub: string;
  session_id: string;
} {
  return Boolean(claims?.role === "authenticated"
    && typeof claims.sub === "string" && typeof claims.session_id === "string");
}
function supabaseUser(user: LocalAuthUser): Record<string, unknown> {
  return {
    id: user.id,
    aud: "authenticated",
    role: "authenticated",
    email: user.email,
    email_confirmed_at: user.created_at,
    confirmed_at: user.created_at,
    created_at: user.created_at,
    updated_at: user.updated_at,
    app_metadata: user.app_metadata,
    user_metadata: user.user_metadata,
  };
}
async function handleRest(request: NextRequest, path: string[]): Promise<NextResponse> {
  if (!hasPublishableKey(request)) return errorResponse("unauthorized", 401);
  if (!["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"].includes(request.method)) {
    return errorResponse("method_not_allowed", 405);
  }
  if (!["GET", "HEAD", "OPTIONS"].includes(request.method) && hasUnsafeOrigin(request)) {
    return errorResponse("origin_not_allowed", 403);
  }
  if (path.length < 2 || path[0] !== "rest" || path[1] !== "v1") return errorResponse("not_found", 404);
  const suppliedToken = bearerToken(request);
  if (suppliedToken === undefined) return errorResponse("unauthorized", 401);
  let token = createPortableAnonToken();
  if (suppliedToken && suppliedToken !== process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim()) {
    const claims = verifiedClaims(suppliedToken);
    if (!claims) {
      return errorResponse("unauthorized", 401);
    }
    if (claims.role === "service_role") {
      const segments = path.slice(2);
      const isAllowlistedServerRpc = request.method === "POST"
        && isJsonRequest(request)
        && segments.length === 2
        && segments[0] === "rpc"
        && SERVER_ONLY_RPC_ALLOWLIST.has(segments[1])
        && new URL(request.url).search === "";
      if (!isAllowlistedServerRpc) return errorResponse("unauthorized", 401);
    } else if ((claims.role !== "anon" && claims.role !== "authenticated")
      || (claims.role === "authenticated" && !isUserClaims(claims))) {
      return errorResponse("unauthorized", 401);
    }
    token = suppliedToken;
  }
  const base = getPostgrestUrl();
  if (!base) return errorResponse("service_unavailable", 503);
  const segments = path.slice(2);
  if (segments.some((item) => !item || item === "." || item === ".." || /[\\/]/.test(item))) {
    return errorResponse("not_found", 404);
  }
  // The browser speaks the Supabase-compatible /rest/v1 contract; the private
  // PostgREST server exposes its API at /. Strip the compatibility prefix here.
  const upstream = new URL("/" + segments.map(encodeURIComponent).join("/"), base.origin);
  upstream.search = new URL(request.url).search;
  const headers = new Headers();
  for (const name of ["accept", "prefer", "range", "content-type", "content-profile", "accept-profile"]) {
    const value = request.headers.get(name);
    if (value) headers.set(name, value);
  }
  headers.set("authorization", "Bearer " + token);
  headers.set("apikey", token);
  let body: ArrayBuffer | undefined;
  if (!["GET", "HEAD", "OPTIONS"].includes(request.method)) {
    const isLocalFileUploadRpc = request.method === "POST"
      && isJsonRequest(request)
      && segments.length === 2
      && segments[0] === "rpc"
      && segments[1] === "store_my_local_account_file"
      && new URL(request.url).search === "";
    const bytes = await readBoundedBody(
      request,
      isLocalFileUploadRpc ? MAX_LOCAL_FILE_RPC_BODY_BYTES : MAX_REST_BODY_BYTES,
    );
    if (!bytes) return errorResponse("invalid_or_oversized_body", 413);
    body = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
  }
  try {
    const response = await fetch(upstream, {
      method: request.method,
      headers,
      body,
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(10_000),
    });
    const bytes = await readBoundedBody(response, MAX_REST_RESPONSE_BYTES);
    if (!bytes) return errorResponse("upstream_response_too_large", 502);
    const responseHeaders = new Headers();
    for (const name of ["content-type", "content-range", "content-location", "preference-applied", "etag"]) {
      const value = response.headers.get(name);
      if (value) responseHeaders.set(name, value);
    }
    responseHeaders.set("cache-control", "no-store");
    responseHeaders.set("x-content-type-options", "nosniff");
    const responseBody = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
    return new NextResponse(responseBody, { status: response.status, headers: responseHeaders });
  } catch {
    return errorResponse("service_unavailable", 503);
  }
}
async function currentUser(userId: string, sessionId: string): Promise<LocalAuthUser | null> {
  const value = await callPortableAuthRpc<unknown>("nodria_local_auth_get_user", {
    p_user_id: userId,
    p_session_id: sessionId,
  });
  return parsePortableAuthUser(value);
}
async function handleAuth(request: NextRequest, path: string[]): Promise<NextResponse> {
  if (!hasPublishableKey(request)) return errorResponse("unauthorized", 401);
  if (hasUnsafeOrigin(request)) return errorResponse("origin_not_allowed", 403);
  if (path.length < 3 || path[0] !== "auth" || path[1] !== "v1") return errorResponse("not_found", 404);
  const action = path[2];
  if (action === "health" && request.method === "GET") {
    try {
      await checkPortableDatabaseHealth();
      return NextResponse.json({ status: "ok", database: "ok" }, { headers: { "cache-control": "no-store" } });
    } catch {
      return errorResponse("service_unavailable", 503);
    }
  }
  if (action === "token" && request.method === "POST") {
    if (!isJsonRequest(request)) return errorResponse("invalid_request", 400);
    const parsed = await readJson(request, MAX_AUTH_BODY_BYTES);
    if (!parsed.ok) return errorResponse("invalid_request", parsed.status);
    const grant = new URL(request.url).searchParams.get("grant_type");
    try {
      if (grant === "password") {
        const email = typeof parsed.value.email === "string" ? parsed.value.email.trim().toLowerCase() : "";
        const password = typeof parsed.value.password === "string" ? parsed.value.password : "";
        if (!email || email.length > 254 || !password || Buffer.byteLength(password, "utf8") > 72) {
          return errorResponse("invalid_grant", 400);
        }
        const user = parsePortableAuthUser(await callPortableAuthRpc<unknown>("nodria_local_auth_login", {
          p_email: email, p_password: password,
        }));
        if (!user) return errorResponse("invalid_grant", 400);
        return NextResponse.json(await createPortableAuthSession(user), { headers: { "cache-control": "no-store" } });
      }
      if (grant === "refresh_token") {
        const refreshToken = typeof parsed.value.refresh_token === "string" ? parsed.value.refresh_token : "";
        const session = await rotatePortableAuthSession(refreshToken);
        return session
          ? NextResponse.json(session, { headers: { "cache-control": "no-store" } })
          : errorResponse("invalid_grant", 400);
      }
      return errorResponse("unsupported_grant_type", 400);
    } catch {
      return errorResponse("service_unavailable", 503);
    }
  }
  if (action === "signup" && request.method === "POST") {
    if (!isJsonRequest(request)) return errorResponse("invalid_request", 400);
    const parsed = await readJson(request, MAX_AUTH_BODY_BYTES);
    if (!parsed.ok) return errorResponse("invalid_request", parsed.status);
    const email = typeof parsed.value.email === "string" ? parsed.value.email.trim().toLowerCase() : "";
    const password = typeof parsed.value.password === "string" ? parsed.value.password : "";
    const metadata = parsed.value.data && typeof parsed.value.data === "object" && !Array.isArray(parsed.value.data)
      ? parsed.value.data as Record<string, unknown> : {};
    const fullName = typeof metadata.full_name === "string" ? metadata.full_name.trim() : "";
    const bootstrapCode = typeof metadata.bootstrap_code === "string" ? metadata.bootstrap_code.trim() : "";
    if (!email || email.length > 254 || !password || Buffer.byteLength(password, "utf8") > 72
      || fullName.length > 120 || bootstrapCode.length > 256) return errorResponse("invalid_request", 400);
    try {
      const user = parsePortableAuthUser(await callPortableAuthRpc<unknown>("nodria_local_auth_signup", {
        p_email: email,
        p_password: password,
        p_full_name: fullName || email.split("@")[0],
        p_bootstrap_code: bootstrapCode || null,
      }));
      if (!user) return errorResponse("signup_not_completed", 400);
      return NextResponse.json(await createPortableAuthSession(user), {
        status: 200, headers: { "cache-control": "no-store" },
      });
    } catch {
      return errorResponse("service_unavailable", 503);
    }
  }
  if (action === "user" && request.method === "GET") {
    const token = bearerToken(request);
    if (!token || token === process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim()) {
      return errorResponse("unauthorized", 401);
    }
    const claims = verifiedClaims(token);
    if (!isUserClaims(claims)) return errorResponse("unauthorized", 401);
    try {
      const user = await currentUser(claims.sub, claims.session_id);
      return user
        ? NextResponse.json(supabaseUser(user), { headers: { "cache-control": "no-store" } })
        : errorResponse("unauthorized", 401);
    } catch {
      return errorResponse("service_unavailable", 503);
    }
  }
  if (action === "user" && ["PUT", "PATCH"].includes(request.method)) {
    if (!isJsonRequest(request)) return errorResponse("invalid_request", 400);
    const token = bearerToken(request);
    if (!token || token === process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim()) {
      return errorResponse("unauthorized", 401);
    }
    const claims = verifiedClaims(token);
    if (!isUserClaims(claims)) return errorResponse("unauthorized", 401);
    const parsed = await readJson(request, MAX_AUTH_BODY_BYTES);
    if (!parsed.ok) return errorResponse("invalid_request", parsed.status);
    const password = typeof parsed.value.password === "string" ? parsed.value.password : "";
    if (!password || Buffer.byteLength(password, "utf8") > 72) return errorResponse("invalid_request", 400);
    try {
      const updated = await callPortableAuthRpc<boolean>("nodria_local_auth_update_password", {
        p_user_id: claims.sub, p_session_id: claims.session_id, p_password: password,
      });
      if (!updated) return errorResponse("unauthorized", 401);
      const user = await currentUser(claims.sub, claims.session_id);
      return user
        ? NextResponse.json({ user: supabaseUser(user) }, { headers: { "cache-control": "no-store" } })
        : errorResponse("unauthorized", 401);
    } catch {
      return errorResponse("service_unavailable", 503);
    }
  }
  if (action === "logout" && request.method === "POST") {
    const token = bearerToken(request);
    if (!token || token === process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim()) {
      return errorResponse("unauthorized", 401);
    }
    const claims = verifiedClaims(token);
    if (!isUserClaims(claims)) return errorResponse("unauthorized", 401);
    const scope = new URL(request.url).searchParams.get("scope");
    if (scope && scope !== "local") return errorResponse("logout_scope_not_supported", 501);
    try {
      await callPortableAuthRpc<boolean>("nodria_local_auth_revoke_session", {
        p_user_id: claims.sub, p_session_id: claims.session_id,
      });
      return new NextResponse(null, { status: 204, headers: { "cache-control": "no-store" } });
    } catch {
      return errorResponse("service_unavailable", 503);
    }
  }
  if (action === "recover" && request.method === "POST") {
    return errorResponse("external_email_delivery_not_configured", 501);
  }
  return errorResponse("not_found", 404);
}
export async function handlePortableGateway(request: NextRequest, context: RouteContext): Promise<NextResponse> {
  const runtimeMode = getRuntimeMode();
  if (runtimeMode !== "lan" && runtimeMode !== "local") return errorResponse("not_found", 404);
  if (!getPortableJwtSecretForVerification()) return errorResponse("service_unavailable", 503);
  if (!hasAllowedHost(request)) return errorResponse("host_not_allowed", 403);
  const { path } = await context.params;
  if (!Array.isArray(path) || path.length === 0
    || path.some((item) => !item || item === "." || item === ".." || /[\\/]/.test(item))) {
    return errorResponse("not_found", 404);
  }
  if (path[0] === "rest") return handleRest(request, path);
  if (path[0] === "auth") return handleAuth(request, path);
  return errorResponse("not_found", 404);
}
