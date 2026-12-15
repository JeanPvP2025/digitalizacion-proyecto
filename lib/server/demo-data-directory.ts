import "server-only";

import { isAbsolute, join } from "node:path";
import { assertLocalDemoMode } from "@/lib/server/data-mode";

export function getDemoDataDirectory() {
  assertLocalDemoMode();
  const override = process.env.NODRIA_DEMO_DATA_DIR;
  if (override && !isAbsolute(override)) throw new Error("NODRIA_DEMO_DATA_DIR must be an absolute path.");
  return override || join(process.cwd(), ".data");
}
