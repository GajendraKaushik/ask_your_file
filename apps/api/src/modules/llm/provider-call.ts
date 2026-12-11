import { LlmUnavailableError } from "./llm-provider.js";
import { readServerSentEvents } from "./read-server-sent-events.js";

const DEFAULT_RETRY_AFTER_SECONDS = 60;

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
  const timeout = AbortSignal.timeout(context.timeoutMs);
  const signal = context.signal ? AbortSignal.any([context.signal, timeout]) : timeout;
  let response: Response;
  try {
    response = await context.fetchImpl(request.url, { ...request.init, signal });
  } catch (error) {
    throw toProviderFailure(context, error);
  }
  if (!response.ok) throw statusFailure(context.provider, response);
  return response;
}

/** Yields the text of each server-sent event, mapping read failures the same way as a call. */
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
    throw toProviderFailure(context, error);
  }
}

/** Parses JSON without throwing, so a malformed event is skipped or treated as a malformed reply. */
export function parseJsonOrUndefined(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

function toProviderFailure(context: ProviderCallContext, error: unknown): unknown {
  if (error instanceof LlmUnavailableError) return error;
  if (context.signal?.aborted) return error;
  const isTimeout =
    error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError");
  return new LlmUnavailableError(context.provider, isTimeout ? "timeout" : "network");
}

function statusFailure(provider: string, response: Response): LlmUnavailableError {
  if (response.status === 429) {
    return new LlmUnavailableError(provider, "rate_limited", readRetryAfterSeconds(response));
  }
  if (response.status >= 500) return new LlmUnavailableError(provider, "server_error");
  return new LlmUnavailableError(provider, "rejected");
}

function readRetryAfterSeconds(response: Response): number {
  const seconds = Number(response.headers.get("retry-after"));
  return Number.isFinite(seconds) && seconds > 0 ? seconds : DEFAULT_RETRY_AFTER_SECONDS;
}
