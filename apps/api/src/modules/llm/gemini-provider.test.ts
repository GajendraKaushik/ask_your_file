import { describe, expect, it } from "vitest";
import { createGeminiProvider } from "./gemini-provider.js";
import { LlmUnavailableError } from "./llm-provider.js";
import { fakeFetch, jsonReply, sseReply, type FakeReply } from "./provider-test-fetch.js";

const geminiBody = (text: string) => ({ candidates: [{ content: { parts: [{ text }] } }] });
const request = { system: "system rules", user: "question" };

function providerWith(
  replies: ConstructorParameters<typeof Object>[0] extends never ? never : FakeReply[],
) {
  const fake = fakeFetch(replies);
  const provider = createGeminiProvider({
    name: "gemini-flash",
    apiKey: "test-key",
    model: "gemini-test",
    timeoutMs: 20000,
    fetchImpl: fake.impl,
  });
  return { provider, calls: fake.calls };
}

describe("createGeminiProvider", () => {
  it("sends the key in a header, never in the URL", async () => {
    const { provider, calls } = providerWith([jsonReply(geminiBody("hello"))]);
    await expect(provider.generateText(request)).resolves.toBe("hello");
    expect(calls[0]?.url).not.toContain("test-key");
    expect(new Headers(calls[0]?.init.headers).get("x-goog-api-key")).toBe("test-key");
  });

  it("reports a rate limit with the retry-after hint", async () => {
    const { provider } = providerWith([jsonReply({}, 429, { "retry-after": "12" })]);
    const failure = await provider.generateText(request).catch((error: unknown) => error);
    expect(failure).toMatchObject({ reason: "rate_limited", retryAfterSeconds: 12 });
  });

  it("reports a server error as unavailable", async () => {
    const { provider } = providerWith([jsonReply({}, 503)]);
    await expect(provider.generateText(request)).rejects.toMatchObject({ reason: "server_error" });
  });

  it("reports a timeout as unavailable", async () => {
    const timeout = new DOMException("timed out", "TimeoutError");
    const { provider } = providerWith([timeout]);
    await expect(provider.generateText(request)).rejects.toMatchObject({ reason: "timeout" });
  });

  it("reports an unexpected reply shape as malformed", async () => {
    const { provider } = providerWith([jsonReply({ unexpected: true })]);
    await expect(provider.generateText(request)).rejects.toBeInstanceOf(LlmUnavailableError);
  });

  it("streams the text of each event", async () => {
    const events = [
      `data: ${JSON.stringify(geminiBody("Hel"))}\n\n`,
      `data: ${JSON.stringify(geminiBody("lo"))}\n\n`,
    ];
    const { provider } = providerWith([sseReply(events)]);
    const chunks: string[] = [];
    for await (const chunk of provider.streamText(request)) chunks.push(chunk);
    expect(chunks.join("")).toBe("Hello");
  });
});

describe("createGeminiProvider request behaviour", () => {
  it("aborts a request that outlives its timeout", async () => {
    const provider = createGeminiProvider({
      name: "gemini-flash",
      apiKey: "test-key",
      model: "gemini-test",
      timeoutMs: 10,
      fetchImpl: (_url, init) =>
        new Promise<Response>((_, rejectRequest) => {
          init?.signal?.addEventListener("abort", () => rejectRequest(init.signal?.reason));
        }),
    });
    await expect(provider.generateText(request)).rejects.toMatchObject({ reason: "timeout" });
  });

  it("reports a streamed chunk with no candidates as malformed instead of an empty answer", async () => {
    const { provider } = providerWith([sseReply(['data: {"candidates":[]}\n\n'])]);
    const read = async () => {
      for await (const chunk of provider.streamText(request)) void chunk;
    };
    await expect(read()).rejects.toMatchObject({ reason: "malformed_reply" });
  });
});
