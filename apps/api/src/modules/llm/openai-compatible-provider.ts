import { z } from "zod";
import { LlmUnavailableError, type LlmProvider, type LlmRequest } from "./llm-provider.js";
import {
  callProvider,
  parseJsonOrUndefined,
  readJsonBody,
  streamEventText,
  type ProviderCallContext,
} from "./provider-call.js";

const DONE_MARKER = "[DONE]";

const replySchema = z.object({
  choices: z.array(z.object({ message: z.object({ content: z.string().nullable() }) })).min(1),
});

const streamChunkSchema = z.object({
  choices: z.array(z.object({ delta: z.object({ content: z.string().nullish() }) })).min(1),
});

interface OpenAiCompatibleProviderOptions {
  name: string;
  baseUrl: string;
  apiKey: string;
  model: string;
  timeoutMs: number;
  fetchImpl?: typeof fetch;
}

export function createOpenAiCompatibleProvider(
  options: OpenAiCompatibleProviderOptions,
): LlmProvider {
  const context = (signal?: AbortSignal): ProviderCallContext => ({
    provider: options.name,
    timeoutMs: options.timeoutMs,
    signal,
    fetchImpl: options.fetchImpl ?? fetch,
  });
  const send = (request: LlmRequest, stream: boolean) =>
    callProvider(context(request.signal), {
      url: `${options.baseUrl}/chat/completions`,
      init: {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${options.apiKey}` },
        body: JSON.stringify({
          model: options.model,
          stream,
          messages: [
            { role: "system", content: request.system },
            { role: "user", content: request.user },
          ],
        }),
      },
    });

  return {
    name: options.name,
    async generateText(request) {
      const response = await send(request, false);
      const parsed = replySchema.safeParse(await readJsonBody(context(request.signal), response));
      if (!parsed.success) throw new LlmUnavailableError(options.name, "malformed_reply");
      return parsed.data.choices[0]?.message.content ?? "";
    },
    streamText(request) {
      return streamChatText(context(request.signal), send(request, true));
    },
  };
}

async function* streamChatText(
  context: ProviderCallContext,
  response: Promise<Response>,
): AsyncGenerator<string> {
  const body = (await response).body;
  yield* streamEventText(context, body, (data) => {
    if (data === DONE_MARKER) return null;
    const parsed = streamChunkSchema.safeParse(parseJsonOrUndefined(data));
    if (!parsed.success) throw new LlmUnavailableError(context.provider, "malformed_reply");
    return parsed.data.choices[0]?.delta.content ?? null;
  });
}
