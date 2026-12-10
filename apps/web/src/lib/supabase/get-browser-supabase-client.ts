import { createBrowserClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import { publicEnv } from "../public-env";

let browserClient: SupabaseClient | undefined;

/** One client per browser tab; it keeps the session in cookies shared with the server. */
export function getBrowserSupabaseClient(): SupabaseClient {
  browserClient ??= createBrowserClient(publicEnv.supabaseUrl, publicEnv.supabasePublishableKey);
  return browserClient;
}
