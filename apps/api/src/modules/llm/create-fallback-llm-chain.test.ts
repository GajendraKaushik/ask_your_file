import { describe, expect, it } from "vitest";
import { AiBusyError } from "./llm-busy-error.js";
import { createFallbackLlmChain } from "./create-fallback-llm-chain.js";
import { LlmUnavailableError, type LlmProvider } from "./llm-provider.js";

const request = { system: "s", user: "u" };

/** A scripted provider: each call consumes the next entry, which is a text or an error. */
function scripted(
  name: string,
  replies: (string | Error)[],
  streamChunks?: string[],
): LlmProvider & { calls: number } {
  const provider = {
    name,
    calls: 0,
    async generateText() {
      provider.calls += 1;
      const next = replies.shift();
      if (next === undefined) throw new Error("no scripted reply");
      if (next instanceof Error) throw next;
      return next;
    },
    async *streamText() {
      provider.calls += 1;
      for (const chunk of streamChunks ?? []) yield chunk;
      if (streamChunks === undefined) throw new LlmUnavailableError(name, "server_error");
    },
  };
  return provider;
}

const limited = (name: string, seconds?: number) =>
  new LlmUnavailableError(name, "rate_limited", seconds);
const parseJson = (text: string) => JSON.parse(text) as { ok: boolean };

describe("createFallbackLlmChain generateStructured", () => {
  it("falls through to the next provider when one is rate-limited", async () => {
    const chain = createFallbackLlmChain([
      scripted("a", [limited("a")]),
      scripted("b", ['{"ok":true}']),
    ]);
    await expect(chain.generateStructured(request, parseJson)).resolves.toEqual({ ok: true });
  });

  it("repairs malformed JSON once with the same provider", async () => {
    const first = scripted("a", ["not json", '{"ok":true}']);
    const chain = createFallbackLlmChain([first]);
    await expect(chain.generateStructured(request, parseJson)).resolves.toEqual({ ok: true });
    expect(first.calls).toBe(2);
  });

  it("skips a provider whose repair is still malformed", async () => {
    const chain = createFallbackLlmChain([
      scripted("a", ["bad", "still bad"]),
      scripted("b", ['{"ok":true}']),
    ]);
    await expect(chain.generateStructured(request, parseJson)).resolves.toEqual({ ok: true });
  });

  it("returns AI_BUSY with the shortest retry-after when every provider is rate-limited", async () => {
    const chain = createFallbackLlmChain([
      scripted("a", [limited("a", 30)]),
      scripted("b", [limited("b", 10)]),
    ]);
    const failure = await chain
      .generateStructured(request, parseJson)
      .catch((error: unknown) => error);
    expect(failure).toBeInstanceOf(AiBusyError);
    expect(failure).toMatchObject({ code: "AI_BUSY", retryAfterSeconds: 10 });
  });

  it("defaults the retry-after to 60 seconds when no provider gives a hint", async () => {
    const chain = createFallbackLlmChain([
      scripted("a", [new LlmUnavailableError("a", "server_error")]),
    ]);
    const failure = await chain
      .generateStructured(request, parseJson)
      .catch((error: unknown) => error);
    expect(failure).toMatchObject({ code: "AI_BUSY", retryAfterSeconds: 60 });
  });

  it("returns LLM_NOT_CONFIGURED, not AI_BUSY, when no provider is configured", async () => {
    const chain = createFallbackLlmChain([]);
    await expect(chain.generateStructured(request, parseJson)).rejects.toMatchObject({
      code: "LLM_NOT_CONFIGURED",
    });
  });
});

describe("createFallbackLlmChain streamText", () => {
  it("returns LLM_NOT_CONFIGURED when no provider is configured", async () => {
    const chain = createFallbackLlmChain([]);
    const drain = async () => {
      for await (const _chunk of chain.streamText(request)) void _chunk;
    };
    await expect(drain()).rejects.toMatchObject({ code: "LLM_NOT_CONFIGURED" });
  });

  it("falls back when a provider fails before its first chunk", async () => {
    const chain = createFallbackLlmChain([scripted("a", []), scripted("b", [], ["hi"])]);
    const chunks: string[] = [];
    for await (const chunk of chain.streamText(request)) chunks.push(chunk);
    expect(chunks).toEqual(["hi"]);
  });

  it("does not fall back after output has started, so the client sees one answer", async () => {
    const broken: LlmProvider = {
      name: "a",
      generateText: async () => "",
      async *streamText() {
        yield "partial";
        throw new LlmUnavailableError("a", "network");
      },
    };
    const chain = createFallbackLlmChain([broken, scripted("b", [], ["other"])]);
    const read = async () => {
      for await (const chunk of chain.streamText(request)) void chunk;
    };
    await expect(read()).rejects.toMatchObject({ code: "AI_BUSY" });
  });

  it("rethrows a caller abort without trying another provider", async () => {
    const aborted: LlmProvider = {
      name: "a",
      generateText: async () => "",
      streamText: () => abortedStream(),
    };
    const next = scripted("b", [], ["never"]);
    const chain = createFallbackLlmChain([aborted, next]);
    const read = async () => {
      for await (const chunk of chain.streamText(request)) void chunk;
    };
    await expect(read()).rejects.toMatchObject({ name: "AbortError" });
    expect(next.calls).toBe(0);
  });
});

async function* abortedStream(): AsyncGenerator<string> {
  yield* [];
  throw new DOMException("client left", "AbortError");
}
