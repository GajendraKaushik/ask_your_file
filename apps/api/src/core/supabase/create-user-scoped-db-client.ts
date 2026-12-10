import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { STATELESS_CLIENT_OPTIONS } from "./stateless-client-options.js";

interface SupabaseConnection {
  supabaseUrl: string;
  supabasePublishableKey: string;
}

export type UserScopedDbClientFactory = (accessToken: string) => SupabaseClient;

/**
 * Clients that talk to Postgres and Storage *as the signed-in user*, so Row-Level Security
 * applies to every query even if a route forgets to filter by user. Use these in request paths.
 */
export function createUserScopedDbClientFactory({
  supabaseUrl,
  supabasePublishableKey,
}: SupabaseConnection): UserScopedDbClientFactory {
  return (accessToken) =>
    createClient(supabaseUrl, supabasePublishableKey, {
      ...STATELESS_CLIENT_OPTIONS,
      global: { headers: { Authorization: `Bearer ${accessToken}` } },
    });
}
