import "server-only";

import { createSupabaseServiceClient } from "@/lib/supabase/service-client";

/** Fulfillment RPCs are service-role only; call this after checking staff access. */
export function createOperationsServiceClient() {
  return createSupabaseServiceClient();
}
