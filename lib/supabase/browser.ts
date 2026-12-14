"use client";

import { createBrowserClient } from "@supabase/ssr";
import { getSupabaseCredentials } from "@/lib/supabase/config";

let browserClient: ReturnType<typeof createBrowserClient> | null = null;

export function createSupabaseBrowserClient() {
  const credentials = getSupabaseCredentials();
  if (!credentials) return null;
  const url = process.env.NEXT_PUBLIC_PORTABLE_EDITION === "true" && typeof window !== "undefined"
    ? new URL("/api/supabase-local", window.location.origin).toString()
    : credentials.url;
  browserClient ??= createBrowserClient(url, credentials.key);
  return browserClient;
}
