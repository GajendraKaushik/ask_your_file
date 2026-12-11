import { ApiRequestError, codeFromErrorBody } from "./api-error";

/** Turns a non-2xx response into an ApiRequestError carrying the server's error code. */
export async function throwIfResponseFailed(response: Response): Promise<void> {
  if (response.ok) return;
  const body: unknown = await response.json().catch(() => undefined);
  throw new ApiRequestError(codeFromErrorBody(body), response.status);
}
