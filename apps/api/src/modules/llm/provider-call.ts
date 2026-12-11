import { DEFAULT_RETRY_AFTER_SECONDS } from "./llm-busy-error.js";
import { LlmUnavailableError, type LlmFailureReason } from "./llm-provider.js";
import { readServerSentEvents } from "./read-server-sent-events.js";

export interface ProviderCallContext {
  provider: string;
  timeoutMs: number;
  signal?: AbortSignal;
  fetchImpl: typeof fetch;
}

interface ProviderHttpRequest {
  url: string;
  init: RequestInit;
}

/**
 * Sends one request to a provider. A timeout, a network failure, a rate limit or a server error
 * becomes LlmUnavailableError so the chain can fall through. A caller abort is rethrown untouched,
 * because the client has gone and no other provider should be tried.
 */
export async function callProvider(
  context: ProviderCallContext,
  request: ProviderHttpRequest,
): Promise<Response> {
  let response: Response;
  try {
    response = await context.fetchImpl(request.url, {
      ...request.init,
      signal: requestSignal(context),
    });
  } catch (error) {
    throw toProviderFailure(context, error, "network");
  }
  if (!response.ok) throw await statusFailure(context.provider, response);
  return response;
}

/** Reads a JSON reply body; a body that is not JSON is a malformed reply, a timeout is a timeout. */
export async function readJsonBody(
  context: ProviderCallContext,
  response: Response,
): Promise<unknown> {
  try {
    return await response.json();
  } catch (error) {
    throw toProviderFailure(context, error, "malformed_reply");
  }
}

/**
 * Yields the text of each server-sent event. The extractor may throw LlmUnavailableError for an
 * event it cannot use, which ends the stream the same way a failed reply would.
 */
export async function* streamEventText(
  context: ProviderCallContext,
  body: ReadableStream<Uint8Array> | null,
  extractText: (data: string) => string | null,
): AsyncGenerator<string> {
  try {
    for await (const data of readServerSentEvents(body)) {
      const text = extractText(data);
      if (text) yield text;
    }
  } catch (error) {
    throw toProviderFailure(context, error, "network");
  }
}

/** Parses JSON without throwing; the caller decides whether an unparseable event is an error. */
export function parseJsonOrUndefined(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

function requestSignal(context: ProviderCallContext): AbortSignal {
  const timeout = AbortSignal.timeout(context.timeoutMs);
  return context.signal ? AbortSignal.any([context.signal, timeout]) : timeout;
}

function toProviderFailure(
  context: ProviderCallContext,
  error: unknown,
  fallback: LlmFailureReason,
): unknown {
  if (error instanceof LlmUnavailableError) return error;
  if (context.signal?.aborted) return error;
  const isTimeout =
    error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError");
  return new LlmUnavailableError(context.provider, isTimeout ? "timeout" : fallback);
}

async function statusFailure(provider: string, response: Response): Promise<LlmUnavailableError> {
  await response.body?.cancel().catch(() => undefined);
  if (response.status === 429) {
    return new LlmUnavailableError(provider, "rate_limited", readRetryAfterSeconds(response));
  }
  if (response.status >= 500) return new LlmUnavailableError(provider, "server_error");
  return new LlmUnavailableError(provider, "rejected");
}

/** Retry-After is either a number of seconds or an HTTP date. */
function readRetryAfterSeconds(response: Response): number {
  const header = response.headers.get("retry-after");
  if (!header) return DEFAULT_RETRY_AFTER_SECONDS;
  const seconds = Number(header);
  if (Number.isFinite(seconds)) return seconds > 0 ? seconds : DEFAULT_RETRY_AFTER_SECONDS;
  const secondsUntilDate = Math.ceil((Date.parse(header) - Date.now()) / 1000);
  return Number.isFinite(secondsUntilDate) && secondsUntilDate > 0
    ? secondsUntilDate
    : DEFAULT_RETRY_AFTER_SECONDS;
}
