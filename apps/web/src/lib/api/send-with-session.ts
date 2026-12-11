import { getBrowserSupabaseClient } from "../supabase/get-browser-supabase-client";
import { SessionExpiredError } from "./api-error";

/** The browser's current access token, refreshed first when asked. */
async function readAccessToken(refresh: boolean): Promise<string> {
  const supabase = getBrowserSupabaseClient();
  const result = refresh ? await supabase.auth.refreshSession() : await supabase.auth.getSession();
  const token = result.data.session?.access_token;
  if (!token) throw new SessionExpiredError();
  return token;
}

/**
 * Runs one request with the current token. A 401 means the token expired, so the session is refreshed
 * once and the request is sent again. If the refresh fails, the caller gets SessionExpiredError.
 */
export async function sendWithSession<T extends { status: number }>(
  attempt: (accessToken: string) => Promise<T>,
): Promise<T> {
  const first = await attempt(await readAccessToken(false));
  if (first.status !== 401) return first;
  return attempt(await readAccessToken(true));
}
