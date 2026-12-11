"use client";

import { useEffect, useState } from "react";
import { getBrowserSupabaseClient } from "../../lib/supabase/get-browser-supabase-client";

/**
 * Whether the shared daily budget is used up. Null while the answer is loading. If the check itself
 * fails, sign-ups stay open: the per-user limits still apply, so the budget is only a soft guard.
 */
export function useSignUpsPaused(): boolean | null {
  const [isPaused, setIsPaused] = useState<boolean | null>(null);

  useEffect(() => {
    getBrowserSupabaseClient()
      .rpc("is_global_budget_exhausted")
      .then(({ data, error }) => setIsPaused(error ? false : data === true));
  }, []);

  return isPaused;
}
