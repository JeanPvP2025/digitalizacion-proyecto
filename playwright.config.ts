import { defineConfig, devices } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";

// Keep demo orders and test artifacts away from the developer's .data directory.
const runDirectory = process.env.NODRIA_PLAYWRIGHT_RUN_DIR ??= join(tmpdir(), `nodria-playwright-${randomUUID()}`);
if (dirname(resolve(runDirectory)) !== resolve(tmpdir()) ||
    !/^nodria-playwright-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(runDirectory.split(/[\\/]/).at(-1) ?? "")) {
  throw new Error("NODRIA_PLAYWRIGHT_RUN_DIR must be a dedicated NODRIA directory under the system temporary directory.");
}

const port = 4317;
const baseURL = `http://127.0.0.1:${port}`;

export default defineConfig({
  testDir: "./tests/e2e",
  // This suite requires local Supabase credentials and owns a destructive local fixture lifecycle.
  // It has its own config/runner and must not be discovered by the demo-only E2E gate.
  testIgnore: [
    "**/checkout-connected/**",
    "**/connected-domains/**",
    "**/ux-audit/roles.spec.ts",
    "**/ux-audit/customer-b2b.spec.ts",
  ],
  outputDir: join(runDirectory, "results"),
  fullyParallel: false,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  workers: 1,
  reporter: "list",
  use: {
    baseURL,
    ...devices["Desktop Chrome"],
  },
  webServer: {
    command: `corepack pnpm dev --hostname 127.0.0.1 --port ${port}`,
    url: baseURL,
    reuseExistingServer: false,
    timeout: 300_000,
    env: {
      DEMO_MODE: "true",
      NODRIA_DEMO_DATA_DIR: join(runDirectory, "demo-data"),
      NEXT_TELEMETRY_DISABLED: "1",
      NEXT_PUBLIC_SUPABASE_URL: "",
      NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "",
      NEXT_PUBLIC_SITE_URL: baseURL,
    },
  },
});
