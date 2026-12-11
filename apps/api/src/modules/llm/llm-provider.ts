export interface LlmRequest {
  system: string;
  user: string;
  signal?: AbortSignal;
}

/** A model provider. Each one must be free to call; the chain never holds a paid key. */
export interface LlmProvider {
  readonly name: string;
  generateText(request: LlmRequest): Promise<string>;
  streamText(request: LlmRequest): AsyncIterable<string>;
}

export type LlmFailureReason =
  "rate_limited" | "timeout" | "server_error" | "network" | "rejected" | "malformed_reply";

/** A provider could not answer this call. The chain moves on to the next provider. */
export class LlmUnavailableError extends Error {
  constructor(
    readonly provider: string,
    readonly reason: LlmFailureReason,
    readonly retryAfterSeconds?: number,
  ) {
    super(`${provider} unavailable: ${reason}`);
    this.name = "LlmUnavailableError";
  }
}
