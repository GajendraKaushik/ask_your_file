import { z } from "zod";
import { LlmUnavailableError, type LlmProvider, type LlmRequest } from "./llm-provider.js";
import {
  callProvider,
  parseJsonOrUndefined,
  readJsonBody,
  streamEventText,
  type ProviderCallContext,
} from "./provider-call.js";

const GEMINI_MODELS_URL = "https://generativelanguage.googleapis.com/v1beta/models";

const geminiChunkSchema = z.object({
  candidates: z
    .array(
      z.object({
        content: z.object({ parts: z.array(z.object({ text: z.string().optional() })) }),
      }),
    )
    .min(1),
});

interface GeminiProviderOptions {
  name: string;
  apiKey: string;
  model: string;
  timeoutMs: number;
  fetchImpl?: typeof fetch;
}

export function createGeminiProvider(options: GeminiProviderOptions): LlmProvider {
  const context = (signal?: AbortSignal): ProviderCallContext => ({
    provider: options.name,
    timeoutMs: options.timeoutMs,
    signal,
    fetchImpl: options.fetchImpl ?? fetch,
  });
  const send = (request: LlmRequest, method: string, query = "") =>
    callProvider(context(request.signal), {
      url: `${GEMINI_MODELS_URL}/${options.model}:${method}${query}`,
      init: {
        method: "POST",
        headers: { "content-type": "application/json", "x-goog-api-key": options.apiKey },
        body: JSON.stringify(toGeminiBody(request)),
      },
    });

  return {
    name: options.name,
    async generateText(request) {
      const response = await send(request, "generateContent");
      const parsed = geminiChunkSchema.safeParse(
        await readJsonBody(context(request.signal), response),
      );
      if (!parsed.success) throw new LlmUnavailableError(options.name, "malformed_reply");
      return textOf(parsed.data);
    },
    streamText(request) {
      return streamGeminiText(
        context(request.signal),
        send(request, "streamGenerateContent", "?alt=sse"),
      );
    },
  };
}

async function* streamGeminiText(
  context: ProviderCallContext,
  response: Promise<Response>,
): AsyncGenerator<string> {
  const body = (await response).body;
  yield* streamEventText(context, body, (data) => {
    const parsed = geminiChunkSchema.safeParse(parseJsonOrUndefined(data));
    if (!parsed.success) throw new LlmUnavailableError(context.provider, "malformed_reply");
    return textOf(parsed.data);
  });
}

function toGeminiBody(request: LlmRequest) {
  return {
    systemInstruction: { parts: [{ text: request.system }] },
    contents: [{ role: "user", parts: [{ text: request.user }] }],
  };
}

function textOf(data: z.infer<typeof geminiChunkSchema>): string {
  return data.candidates[0]?.content.parts.map((part) => part.text ?? "").join("") ?? "";
}
