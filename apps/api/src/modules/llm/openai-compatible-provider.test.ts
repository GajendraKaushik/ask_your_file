import { describe, expect, it } from "vitest";
import { createOpenAiCompatibleProvider } from "./openai-compatible-provider.js";
import { fakeFetch, jsonReply, sseReply, type FakeReply } from "./provider-test-fetch.js";

function providerWith(replies: FakeReply[], timeoutMs = 20000) {
  const fake = fakeFetch(replies);
  const provider = createOpenAiCompatibleProvider({
    name: "openai-compatible",
    baseUrl: "https://api.example.test/v1",
    apiKey: "test-key",
    model: "model-test",
    timeoutMs,
    fetchImpl: fake.impl,
  });
  return { provider, calls: fake.calls };
}

describe("createOpenAiCompatibleProvider", () => {
  it("returns the first choice's message content with the key in a bearer header", async () => {
    const { provider, calls } = providerWith([
      jsonReply({ choices: [{ message: { content: "answer" } }] }),
    ]);
    await expect(provider.generateText({ system: "s", user: "u" })).resolves.toBe("answer");
    expect(calls[0]?.url).toBe("https://api.example.test/v1/chat/completions");
    expect(new Headers(calls[0]?.init.headers).get("authorization")).toBe("Bearer test-key");
  });

  it("streams deltas and stops at the done marker", async () => {
    const events = [
      'data: {"choices":[{"delta":{"content":"Hi"}}]}\n\n',
      'data: {"choices":[{"delta":{"content":" there"}}]}\n\n',
      "data: [DONE]\n\n",
    ];
    const { provider } = providerWith([sseReply(events)]);
    const chunks: string[] = [];
    for await (const chunk of provider.streamText({ system: "s", user: "u" })) chunks.push(chunk);
    expect(chunks.join("")).toBe("Hi there");
  });

  it("reports a stream chunk it cannot read as a malformed reply instead of an empty answer", async () => {
    const { provider } = providerWith([sseReply(['data: {"unexpected":true}\n\n'])]);
    const read = async () => {
      for await (const chunk of provider.streamText({ system: "s", user: "u" })) void chunk;
    };
    await expect(read()).rejects.toMatchObject({ reason: "malformed_reply" });
  });

  it("reports a rejected key as unavailable so the chain can move on", async () => {
    const { provider } = providerWith([jsonReply({ error: "bad key" }, 401)]);
    await expect(provider.generateText({ system: "s", user: "u" })).rejects.toMatchObject({
      reason: "rejected",
    });
  });

  it("aborts the request when the timeout elapses", async () => {
    const provider = createOpenAiCompatibleProvider({
      name: "openai-compatible",
      baseUrl: "https://api.example.test/v1",
      apiKey: "test-key",
      model: "model-test",
      timeoutMs: 10,
      fetchImpl: (_url, init) =>
        new Promise<Response>((_, rejectRequest) => {
          init?.signal?.addEventListener("abort", () => rejectRequest(init.signal?.reason));
        }),
    });
    await expect(provider.generateText({ system: "s", user: "u" })).rejects.toMatchObject({
      reason: "timeout",
    });
  });

  it("passes a caller abort through untouched so no other provider is tried", async () => {
    const controller = new AbortController();
    controller.abort();
    const { provider } = providerWith([new DOMException("client left", "AbortError")]);
    await expect(
      provider.generateText({ system: "s", user: "u", signal: controller.signal }),
    ).rejects.toMatchObject({
      name: "AbortError",
    });
  });
});
