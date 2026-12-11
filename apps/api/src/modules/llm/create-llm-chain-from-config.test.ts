import { describe, expect, it } from "vitest";
import { createLlmChainFromConfig, type LlmConfig } from "./create-llm-chain-from-config.js";
import { fakeFetch, jsonReply } from "./provider-test-fetch.js";

const baseConfig: LlmConfig = {
  GEMINI_FLASH_MODEL: "gemini-test",
  GEMINI_FLASH_LITE_MODEL: "gemini-lite-test",
  OPENAI_COMPATIBLE_BASE_URL: "https://api.example.test/v1",
  OPENAI_COMPATIBLE_MODEL: "model-test",
  LLM_REQUEST_TIMEOUT_MS: 20000,
};

describe("createLlmChainFromConfig", () => {
  it("skips every provider whose key is not set", async () => {
    const fake = fakeFetch([]);
    const chain = createLlmChainFromConfig(baseConfig, fake.impl);
    await expect(
      chain.generateStructured({ system: "s", user: "u" }, () => 1),
    ).rejects.toMatchObject({
      code: "LLM_NOT_CONFIGURED",
    });
    expect(fake.calls).toHaveLength(0);
  });

  it("tries Gemini Flash, then Flash-Lite, then the free OpenAI-compatible provider", async () => {
    const fake = fakeFetch([
      jsonReply({}, 429),
      jsonReply({}, 429),
      jsonReply({ choices: [{ message: { content: "ok" } }] }),
    ]);
    const chain = createLlmChainFromConfig(
      { ...baseConfig, GEMINI_API_KEY: "g", OPENAI_COMPATIBLE_API_KEY: "o" },
      fake.impl,
    );
    await expect(
      chain.generateStructured({ system: "s", user: "u" }, (text) => text),
    ).resolves.toBe("ok");
    expect(fake.calls.map((call) => new URL(call.url).host)).toEqual([
      "generativelanguage.googleapis.com",
      "generativelanguage.googleapis.com",
      "api.example.test",
    ]);
    expect(fake.calls[0]?.url).toContain("gemini-test");
    expect(fake.calls[1]?.url).toContain("gemini-lite-test");
  });
});
