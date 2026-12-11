import { publicEnv } from "../public-env";
import { ApiUnreachableError } from "./api-error";
import { sendWithSession } from "./send-with-session";

/** Sends a JSON or empty request to the API with the signed-in user's token. */
export function apiRequest(path: string, init: RequestInit = {}): Promise<Response> {
  return sendWithSession((accessToken) =>
    fetchApi(path, {
      ...init,
      headers: { ...init.headers, authorization: `Bearer ${accessToken}` },
    }),
  );
}

async function fetchApi(path: string, init: RequestInit): Promise<Response> {
  try {
    return await fetch(`${publicEnv.apiUrl}${path}`, init);
  } catch {
    throw new ApiUnreachableError();
  }
}

/** Sends the user to sign-in and brings them back to the page they were on. */
export function redirectToSignIn(): void {
  const next = `${window.location.pathname}${window.location.search}`;
  window.location.assign(`/login?${new URLSearchParams({ next }).toString()}`);
}
