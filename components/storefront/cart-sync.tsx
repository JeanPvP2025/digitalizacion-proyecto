"use client";

import { useEffect } from "react";
import { refreshCart } from "@/components/storefront/store-interactions";
import { refreshStorePreferences } from "@/lib/storefront/store-preferences";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";

export function CartSync() {
  useEffect(() => {
    const sync = () => {
      void refreshCart().catch(() => undefined);
      void refreshStorePreferences().catch(() => undefined);
    };
    sync();

    const supabase = createSupabaseBrowserClient();
    const authSubscription = supabase?.auth.onAuthStateChange(() => {
      window.setTimeout(sync, 0);
    }).data.subscription;
    const poll = window.setInterval(() => {
      if (document.visibilityState === "visible") sync();
    }, 12_000);
    window.addEventListener("focus", sync);

    return () => {
      window.clearInterval(poll);
      window.removeEventListener("focus", sync);
      authSubscription?.unsubscribe();
    };
  }, []);

  return null;
}
