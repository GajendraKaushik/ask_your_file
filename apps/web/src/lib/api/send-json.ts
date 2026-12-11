import { apiRequest } from "./api-request";

/** A request with an optional JSON body. The body's content type is set only when there is a body. */
export function sendJson(path: string, method: string, body?: unknown): Promise<Response> {
  return apiRequest(path, {
    method,
    headers: body === undefined ? undefined : { "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}
