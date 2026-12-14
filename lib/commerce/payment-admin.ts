import "server-only";

import { createHash } from "node:crypto";
import { createSupabaseServiceClient } from "@/lib/supabase/service-client";

export type DemoPaymentOutcome = "approved" | "declined" | "insufficient_funds" | "processing" | "temporary_error";

/**
 * `resolve_demo_payment` is deliberately executable only by service_role.
 * Prefer Supabase's server secret key; retain the legacy service-role variable
 * for existing deployments. This module is server-only and never reads a
 * NEXT_PUBLIC_* secret.
 */
export function createSupabasePaymentAdminClient() {
  return createSupabaseServiceClient();
}

export function getDemoPaymentEventId(
  userId: string,
  idempotencyKey: string,
  method: DemoPaymentOutcome,
) {
  return createHash("sha256")
    .update(`${userId}:${idempotencyKey}:${method}`)
    .digest("hex");
}

export function toDatabaseDemoPaymentOutcome(method: DemoPaymentOutcome) {
  return method === "declined" || method === "insufficient_funds" ? "failed" : method;
}
