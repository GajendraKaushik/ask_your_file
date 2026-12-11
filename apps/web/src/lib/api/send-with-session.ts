import { getBrowserSupabaseClient } from "../supabase/get-browser-supabase-client";
import { ApiUnreachableError, SessionExpiredError } from "./api-error";

const HTTP_UNAUTHORIZED = 401;

async function readAccessToken(refresh: boolean): Promise<string> {
  const token = refresh ? await refreshedAccessToken() : await currentAccessToken();
  if (!token) throw new SessionExpiredError();
  return token;
}

async function currentAccessToken(): Promise<string | undefined> {
  const { data } = await getBrowserSupabaseClient().auth.getSession();
  return data.session?.access_token;
}

/** A refresh that cannot reach the auth server is a connectivity problem, not an expired session. */
async function refreshedAccessToken(): Promise<string | undefined> {
  try {
    const { data } = await getBrowserSupabaseClient().auth.refreshSession();
    return data.session?.access_token;
  } catch {
    throw new ApiUnreachableError();
  }
}

/**
 * Runs one request with the current token. A 401 means the token expired, so the session is refreshed
 * once and the request is sent again. A second 401, or no session left to refresh, ends the session.
 */
export async function sendWithSession<T extends { status: number }>(
  attempt: (accessToken: string) => Promise<T>,
): Promise<T> {
  const first = await attempt(await readAccessToken(false));
  if (first.status !== HTTP_UNAUTHORIZED) return first;
  const retried = await attempt(await readAccessToken(true));
  if (retried.status === HTTP_UNAUTHORIZED) throw new SessionExpiredError();
  return retried;
}
