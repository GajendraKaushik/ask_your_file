import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { STATELESS_CLIENT_OPTIONS } from "./stateless-client-options.js";

interface ServiceConnection {
  supabaseUrl: string;
  supabaseSecretKey: string;
}

/**
 * Bypasses Row-Level Security. Only the ingestion worker and account deletion may import it,
 * and every query made with it must filter by the owning user's id.
 */
export function createServiceDbClient({
  supabaseUrl,
  supabaseSecretKey,
}: ServiceConnection): SupabaseClient {
  return createClient(supabaseUrl, supabaseSecretKey, STATELESS_CLIENT_OPTIONS);
}
