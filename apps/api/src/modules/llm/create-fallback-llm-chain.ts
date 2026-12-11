import { AppError } from "../../core/errors/app-error.js";
import { AiBusyError, DEFAULT_RETRY_AFTER_SECONDS } from "./llm-busy-error.js";
import { LlmUnavailableError, type LlmProvider, type LlmRequest } from "./llm-provider.js";

/** One repair retry for malformed JSON from the same provider before it is skipped. */
const MAX_REPAIR_ATTEMPTS = 1;

export interface LlmChain {
  generateStructured<T>(request: LlmRequest, parseReply: (text: string) => T): Promise<T>;
  streamText(request: LlmRequest): AsyncGenerator<string>;
}

/**
 * Tries each provider in order. A provider that is rate-limited, times out, fails or returns
 * unusable JSON is skipped. Streams only fall back before their first chunk, so the client never
 * receives two different answers.
 */
export function createFallbackLlmChain(providers: LlmProvider[]): LlmChain {
  return {
    async generateStructured(request, parseReply) {
      const failures: LlmUnavailableError[] = [];
      for (const provider of providers) {
        try {
          return await generateStructuredFrom(provider, request, parseReply);
        } catch (error) {
          if (!(error instanceof LlmUnavailableError)) throw error;
          failures.push(error);
        }
      }
      throw busyError(providers.length, failures);
    },
    streamText(request) {
      return streamFromFirstAvailable(providers, request);
    },
  };
}

async function generateStructuredFrom<T>(
  provider: LlmProvider,
  request: LlmRequest,
  parseReply: (text: string) => T,
): Promise<T> {
  let reply = await provider.generateText(request);
  for (let attempt = 0; ; attempt += 1) {
    try {
      return parseReply(reply);
    } catch {
      if (attempt >= MAX_REPAIR_ATTEMPTS) {
        throw new LlmUnavailableError(provider.name, "malformed_reply");
      }
      reply = await provider.generateText({
        ...request,
        user: `${request.user}\n\nYour previous reply was not valid JSON for the required schema. Reply again with only the JSON.`,
      });
    }
  }
}

async function* streamFromFirstAvailable(
  providers: LlmProvider[],
  request: LlmRequest,
): AsyncGenerator<string> {
  const failures: LlmUnavailableError[] = [];
  for (const provider of providers) {
    let emitted = false;
    try {
      for await (const chunk of provider.streamText(request)) {
        emitted = true;
        yield chunk;
      }
      return;
    } catch (error) {
      if (!(error instanceof LlmUnavailableError)) throw error;
      failures.push(error);
      if (emitted) break;
    }
  }
  throw busyError(providers.length, failures);
}

/** No provider configured is a setup problem, not a busy service, so waiting would not help. */
function busyError(providerCount: number, failures: LlmUnavailableError[]): AppError {
  if (providerCount === 0)
    return new AppError("LLM_NOT_CONFIGURED", { internalDetail: "no LLM provider is configured" });
  const hints = failures
    .map((failure) => failure.retryAfterSeconds)
    .filter((value): value is number => value !== undefined);
  const retryAfter = hints.length > 0 ? Math.min(...hints) : DEFAULT_RETRY_AFTER_SECONDS;
  const reasons = failures.map((failure) => failure.reason).join(", ");
  return new AiBusyError(retryAfter, `all providers failed: ${reasons}`);
}
