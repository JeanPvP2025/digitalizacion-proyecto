import "server-only";

import { createHash, createHmac, randomBytes, randomUUID, timingSafeEqual } from "node:crypto";
import { z } from "zod";

const ACCESS_TOKEN_TTL_SECONDS = 5 * 60;
const REFRESH_TOKEN_TTL_SECONDS = 30 * 24 * 60 * 60;
const MAX_JWT_LENGTH = 8 * 1024;
const UUID_SCHEMA = z.string().uuid();

const claimsSchema = z.object({
  iss: z.literal("nodria-local"),
  aud: z.enum(["anon", "authenticated"]),
  role: z.enum(["anon", "authenticated", "service_role"]),
  iat: z.number().int().nonnegative(),
  exp: z.number().int().positive(),
  sub: z.string().uuid().optional(),
  session_id: z.string().uuid().optional(),
  email: z.string().email().max(254).optional(),
  app_metadata: z.record(z.string(), z.unknown()).optional(),
  user_metadata: z.record(z.string(), z.unknown()).optional(),
}).passthrough();

export type LocalAuthClaims = z.infer<typeof claimsSchema>;

export type LocalAuthUser = {
  id: string;
  email: string;
  name: string;
  created_at: string;
  updated_at: string;
  app_metadata: Record<string, unknown>;
  user_metadata: Record<string, unknown>;
};

export type LocalAuthSession = {
  access_token: string;
  token_type: "bearer";
  expires_in: number;
  expires_at: number;
  refresh_token: string;
  user: LocalAuthUser;
};

function base64UrlEncode(value: string | Buffer): string {
  return Buffer.from(value).toString("base64url");
}

function base64UrlDecode(value: string): Buffer | null {
  if (!value || !/^[A-Za-z0-9_-]+$/.test(value)) return null;
  const decoded = Buffer.from(value, "base64url");
  if (decoded.toString("base64url") !== value) return null;
  return decoded;
}

function signJwt(payload: Record<string, unknown>, secret: string): string {
  const header = base64UrlEncode(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const claims = base64UrlEncode(JSON.stringify(payload));
  const signingInput = `${header}.${claims}`;
  const signature = createHmac("sha256", secret).update(signingInput).digest("base64url");
  return `${signingInput}.${signature}`;
}

export function verifyPortableJwt(token: string, secret: string, nowSeconds = Math.floor(Date.now() / 1000)): LocalAuthClaims | null {
  if (typeof token !== "string" || token.length > MAX_JWT_LENGTH || !secret || Buffer.byteLength(secret, "utf8") < 32) {
    return null;
  }

  const parts = token.split(".");
  if (parts.length !== 3) return null;
  const [encodedHeader, encodedClaims, encodedSignature] = parts;
  const headerBytes = base64UrlDecode(encodedHeader);
  const claimsBytes = base64UrlDecode(encodedClaims);
  const signature = base64UrlDecode(encodedSignature);
  if (!headerBytes || !claimsBytes || !signature) return null;

  try {
    const header: unknown = JSON.parse(headerBytes.toString("utf8"));
    if (header === null || typeof header !== "object" || Array.isArray(header)) return null;
    const headerRecord = header as Record<string, unknown>;
    if (headerRecord.alg !== "HS256" || headerRecord.typ !== "JWT" || "crit" in headerRecord || "kid" in headerRecord) return null;

    const signingInput = `${encodedHeader}.${encodedClaims}`;
    const expected = createHmac("sha256", secret).update(signingInput).digest();
    if (signature.length !== expected.length || !timingSafeEqual(signature, expected)) return null;

    const parsedClaims: unknown = JSON.parse(claimsBytes.toString("utf8"));
    const result = claimsSchema.safeParse(parsedClaims);
    if (!result.success) return null;

    const claims = result.data;
    const isAnon = claims.role === "anon" && claims.aud === "anon" && claims.sub === undefined && claims.session_id === undefined;
    const isUser = claims.role === "authenticated" && claims.aud === "authenticated" && UUID_SCHEMA.safeParse(claims.sub).success && UUID_SCHEMA.safeParse(claims.session_id).success;
    const isService = claims.role === "service_role" && claims.aud === "authenticated" && claims.sub === undefined && claims.session_id === undefined;
    if (!isAnon && !isUser && !isService) return null;
    if (claims.iat > nowSeconds + 30 || claims.exp <= nowSeconds || claims.exp <= claims.iat) return null;

    const lifetimeLimit = isUser
      ? ACCESS_TOKEN_TTL_SECONDS
      : claims.role === "service_role" ? 60 : REFRESH_TOKEN_TTL_SECONDS;
    if (claims.exp - claims.iat > lifetimeLimit) return null;
    return claims;
  } catch {
    return null;
  }
}

function getLocalJwtSecret(): string {
  const secret = process.env.PGRST_JWT_SECRET?.trim();
  if (!secret || Buffer.byteLength(secret, "utf8") < 32) {
    throw new Error("Local authentication is not configured.");
  }
  return secret;
}

function createInternalToken(role: "anon" | "service_role"): string {
  const now = Math.floor(Date.now() / 1000);
  const exp = now + (role === "anon" ? 60 * 60 : 60);
  return signJwt({ iss: "nodria-local", aud: role === "anon" ? "anon" : "authenticated", role, iat: now, exp }, getLocalJwtSecret());
}

/** Creates a short-lived credential for server-only, allow-listed local RPC calls. */
export function createPortableServiceRoleToken(): string {
  return createInternalToken("service_role");
}

export function createPortableAccessToken(user: LocalAuthUser, sessionId: string): { accessToken: string; expiresAt: number } {
  const now = Math.floor(Date.now() / 1000);
  const expiresAt = now + ACCESS_TOKEN_TTL_SECONDS;
  const accessToken = signJwt({
    iss: "nodria-local",
    aud: "authenticated",
    role: "authenticated",
    sub: user.id,
    session_id: sessionId,
    email: user.email,
    app_metadata: user.app_metadata,
    user_metadata: user.user_metadata,
    iat: now,
    exp: expiresAt,
  }, getLocalJwtSecret());
  return { accessToken, expiresAt };
}

function getPostgrestUrl(): URL {
  const value = process.env.POSTGREST_INTERNAL_URL?.trim();
  if (!value) throw new Error("Local data service is not configured.");
  const url = new URL(value);
  const host = url.hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (url.protocol !== "http:" || !["127.0.0.1", "localhost", "::1"].includes(host)
    || url.username || url.password || url.search || url.hash || url.pathname !== "/") {
    throw new Error("Local data service must use a loopback address.");
  }
  return url;
}

export async function callPortableAuthRpc<T>(
  name: "nodria_local_auth_signup" | "nodria_local_auth_login" | "nodria_local_auth_add_session"
    | "nodria_local_auth_rotate_session" | "nodria_local_auth_get_user" | "nodria_local_auth_revoke_session"
    | "nodria_local_auth_revoke_refresh_token" | "nodria_local_auth_update_password",
  args: Record<string, unknown>,
  timeoutMs = 8_000,
): Promise<T | null> {
  const endpoint = new URL(`/rpc/${name}`, getPostgrestUrl());
  const serviceToken = createInternalToken("service_role");
  const response = await fetch(endpoint, {
    method: "POST",
    headers: {
      authorization: `Bearer ${serviceToken}`,
      apikey: serviceToken,
      "content-type": "application/json",
      accept: "application/json",
    },
    body: JSON.stringify(args),
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(Math.max(100, Math.min(10_000, Math.trunc(timeoutMs)))),
  });

  const text = await response.text();
  if (!response.ok) {
    // SQL and PostgREST error bodies may contain submitted data; never forward them to a client.
    throw new Error("Local authentication database request failed.");
  }
  if (text.length > 64 * 1024) throw new Error("Local authentication response exceeded its limit.");
  try {
    return JSON.parse(text) as T | null;
  } catch {
    throw new Error("Local authentication database response was invalid.");
  }
}

/** Probes a read-only database RPC so launcher readiness cannot pass on HTTP alone. */
export async function checkPortableDatabaseHealth(): Promise<void> {
  await callPortableAuthRpc<unknown>("nodria_local_auth_get_user", {
    p_user_id: randomUUID(),
    p_session_id: randomUUID(),
  }, 1_000);
}

function validateUser(value: unknown): LocalAuthUser | null {
  const schema = z.object({
    id: z.string().uuid(),
    email: z.string().email().max(254),
    name: z.string().min(1).max(120),
    created_at: z.string(),
    updated_at: z.string(),
    app_metadata: z.record(z.string(), z.unknown()),
    user_metadata: z.record(z.string(), z.unknown()),
  });
  const result = schema.safeParse(value);
  return result.success ? result.data : null;
}

export function parsePortableAuthUser(value: unknown): LocalAuthUser | null {
  return validateUser(value);
}

export async function createPortableAuthSession(user: LocalAuthUser): Promise<LocalAuthSession> {
  const refreshToken = randomBytes(32).toString("base64url");
  const sessionId = randomUUID();
  const refreshExpiresAt = new Date(Date.now() + REFRESH_TOKEN_TTL_SECONDS * 1000).toISOString();
  const refreshHash = createHash("sha256").update(refreshToken).digest("hex");
  const stored = await callPortableAuthRpc<boolean>("nodria_local_auth_add_session", {
    p_user_id: user.id,
    p_session_id: sessionId,
    p_refresh_token_hash: refreshHash,
    p_expires_at: refreshExpiresAt,
  });
  if (stored !== true) throw new Error("Could not create a local authentication session.");

  const { accessToken, expiresAt } = createPortableAccessToken(user, sessionId);
  return {
    access_token: accessToken,
    token_type: "bearer",
    expires_in: ACCESS_TOKEN_TTL_SECONDS,
    expires_at: expiresAt,
    refresh_token: refreshToken,
    user,
  };
}

export async function rotatePortableAuthSession(refreshToken: string): Promise<LocalAuthSession | null> {
  if (typeof refreshToken !== "string" || refreshToken.length < 32 || refreshToken.length > 128
    || !/^[A-Za-z0-9_-]+$/.test(refreshToken)) return null;

  const nextRefreshToken = randomBytes(32).toString("base64url");
  const sessionId = randomUUID();
  const refreshExpiresAt = new Date(Date.now() + REFRESH_TOKEN_TTL_SECONDS * 1000).toISOString();
  const rotated = await callPortableAuthRpc<unknown>("nodria_local_auth_rotate_session", {
    p_old_refresh_token_hash: createHash("sha256").update(refreshToken).digest("hex"),
    p_new_session_id: sessionId,
    p_new_refresh_token_hash: createHash("sha256").update(nextRefreshToken).digest("hex"),
    p_new_expires_at: refreshExpiresAt,
  });
  const user = validateUser(rotated);
  if (!user) return null;

  const { accessToken, expiresAt } = createPortableAccessToken(user, sessionId);
  return {
    access_token: accessToken,
    token_type: "bearer",
    expires_in: ACCESS_TOKEN_TTL_SECONDS,
    expires_at: expiresAt,
    refresh_token: nextRefreshToken,
    user,
  };
}

export function createPortableAnonToken(): string {
  return createInternalToken("anon");
}

export function hashPortableRefreshToken(refreshToken: string): string {
  return createHash("sha256").update(refreshToken).digest("hex");
}

export function getPortableJwtSecretForVerification(): string | null {
  const secret = process.env.PGRST_JWT_SECRET?.trim();
  return secret && Buffer.byteLength(secret, "utf8") >= 32 ? secret : null;
}
