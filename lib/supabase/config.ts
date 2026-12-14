import { getRuntimeMode } from "@/lib/runtime/mode";

export type ServerDataMode = "local-demo" | "supabase" | "unavailable";

export type ServerDataModeEnvironment = {
  nodeEnv?: string;
  demoMode?: string;
  supabaseUrl?: string;
  publishableKey?: string;
};

/** Select one persistence source. Partial credentials never enable a demo fallback. */
export function resolveServerDataMode(environment: ServerDataModeEnvironment): ServerDataMode {
  const hasUrl = Boolean(environment.supabaseUrl?.trim());
  const hasKey = Boolean(environment.publishableKey?.trim());

  if (hasUrl !== hasKey) return "unavailable";
  if (hasUrl && hasKey) return "supabase";
  if (environment.nodeEnv === "development" && environment.demoMode === "true") return "local-demo";
  return "unavailable";
}

export function hasSupabaseCredentials(): boolean {
  return getSupabaseCredentials() !== null;
}

export function getSupabaseCredentials() {
  const runtimeMode = getRuntimeMode();
  if (runtimeMode === "misconfigured") return null;
  if ((runtimeMode === "lan" || runtimeMode === "local") && typeof window === "undefined") {
    const configuredPort = Number(process.env.PORT ?? 3000);
    const port = Number.isInteger(configuredPort) && configuredPort > 0 && configuredPort <= 65535
      ? configuredPort
      : 3000;
    const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim();
    return key ? { url: `http://127.0.0.1:${port}/api/supabase-local`, key } : null;
  }
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim();
  if (!url || !key) return null;
  return { url, key };
}
