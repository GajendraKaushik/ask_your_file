import { createAuthServerUserLookup } from "./create-auth-server-user-lookup.js";
import { createAccessTokenVerifier, type AccessTokenVerifier } from "./verify-access-token.js";

interface SupabaseConnection {
  supabaseUrl: string;
  supabasePublishableKey: string;
}

/** The production verifier: local JWKS checks, with Supabase Auth as the fallback. */
export function createSupabaseAccessTokenVerifier(
  connection: SupabaseConnection,
): AccessTokenVerifier {
  return createAccessTokenVerifier({
    supabaseUrl: connection.supabaseUrl,
    fetchUserIdFromAuthServer: createAuthServerUserLookup(connection),
  });
}
