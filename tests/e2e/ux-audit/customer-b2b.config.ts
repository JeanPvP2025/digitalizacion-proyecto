import { defineConfig, devices } from "@playwright/test";
import path from "node:path";
import { assertIsolatedSupabaseApiUrl } from "../isolated-local-supabase";

const baseURL = "http://127.0.0.1:4331";
const supabaseApiUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
if (!supabaseApiUrl) throw new Error("The isolated Supabase API URL is required.");
assertIsolatedSupabaseApiUrl(supabaseApiUrl);
const testArtifacts = process.env.NODRIA_TEST_SUPABASE_WORKDIR ?? process.cwd();

export default defineConfig({
  testDir: ".",
  testMatch: "customer-b2b.spec.ts",
  outputDir: path.join(testArtifacts, ".data/customer-b2b-results"),
  workers: 1,
  retries: 0,
  reporter: "list",
  use: { baseURL, ...devices["Desktop Chrome"], trace: "retain-on-failure" },
  webServer: {
    command: "corepack pnpm dev --hostname 127.0.0.1 --port 4331",
    url: baseURL,
    reuseExistingServer: false,
    timeout: 120_000,
    env: {
      DEMO_MODE: "false",
      NEXT_TELEMETRY_DISABLED: "1",
      NEXT_PUBLIC_SITE_URL: baseURL,
      NEXT_PUBLIC_SUPABASE_URL: supabaseApiUrl,
      NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "",
      SUPABASE_SECRET_KEY: process.env.SUPABASE_SECRET_KEY ?? "",
      SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY ?? "",
    },
  },
});
