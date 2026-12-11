import { createClient } from "@supabase/supabase-js";
import { STATELESS_CLIENT_OPTIONS } from "../../core/supabase/stateless-client-options.js";
import type { FetchUserIdFromAuthServer } from "./verify-access-token.js";

interface AuthServerConnection {
  supabaseUrl: string;
  supabasePublishableKey: string;
}

/** Asks Supabase Auth who owns a token; used only when the token can't be verified locally. */
export function createAuthServerUserLookup({
  supabaseUrl,
  supabasePublishableKey,
}: AuthServerConnection): FetchUserIdFromAuthServer {
  const authClient = createClient(
    supabaseUrl,
    supabasePublishableKey,
    STATELESS_CLIENT_OPTIONS,
  ).auth;

  return async (accessToken) => {
    const { data, error } = await authClient.getUser(accessToken);
    return error ? null : (data.user?.id ?? null);
  };
}
