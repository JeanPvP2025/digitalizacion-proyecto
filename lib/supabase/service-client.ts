import "server-only";

import { createClient } from "@supabase/supabase-js";
import { getRuntimeMode } from "@/lib/runtime/mode";
import { createPortableServiceRoleToken } from "@/lib/supabase/portable-auth";
import { getSupabaseCredentials } from "@/lib/supabase/config";

const authOptions = {
  autoRefreshToken: false,
  persistSession: false,
  detectSessionInUrl: false,
};

/**
 * Creates the server-only client used by service-role RPCs. The portable modes
 * keep the publishable API key in `apikey` and add a short-lived service token
 * only to server-originated requests. The gateway allow-lists its RPC surface.
 */
export function createSupabaseServiceClient() {
  const credentials = getSupabaseCredentials();
  if (!credentials) return null;

  const mode = getRuntimeMode();
  if (mode === "lan" || mode === "local") {
    let serviceToken: string;
    try {
      serviceToken = createPortableServiceRoleToken();
    } catch {
      return null;
    }

    const fetchWithServiceRole: typeof fetch = (input, init) => {
      const headers = new Headers(init?.headers);
      headers.set("authorization", `Bearer ${serviceToken}`);
      return fetch(input, { ...init, headers, redirect: "error" });
    };

    return createClient(credentials.url, credentials.key, {
      auth: authOptions,
      global: { fetch: fetchWithServiceRole },
    });
  }

  const secretKey = process.env.SUPABASE_SECRET_KEY?.trim()
    || process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!secretKey) return null;

  return createClient(credentials.url, secretKey, { auth: authOptions });
}
