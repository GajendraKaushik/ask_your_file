import { createFallbackLlmChain, type LlmChain } from "./create-fallback-llm-chain.js";
import { createGeminiProvider } from "./gemini-provider.js";
import { createOpenAiCompatibleProvider } from "./openai-compatible-provider.js";
import type { LlmProvider } from "./llm-provider.js";

export interface LlmConfig {
  GEMINI_API_KEY?: string;
  GEMINI_FLASH_MODEL: string;
  GEMINI_FLASH_LITE_MODEL: string;
  OPENAI_COMPATIBLE_API_KEY?: string;
  OPENAI_COMPATIBLE_BASE_URL: string;
  OPENAI_COMPATIBLE_MODEL: string;
  LLM_REQUEST_TIMEOUT_MS: number;
}

/** Builds the free fallback order from whatever keys are configured; a provider without a key is skipped. */
export function createLlmChainFromConfig(config: LlmConfig, fetchImpl?: typeof fetch): LlmChain {
  const providers: LlmProvider[] = [];
  if (config.GEMINI_API_KEY) {
    const timeoutMs = config.LLM_REQUEST_TIMEOUT_MS;
    providers.push(
      createGeminiProvider({
        name: "gemini-flash",
        apiKey: config.GEMINI_API_KEY,
        model: config.GEMINI_FLASH_MODEL,
        timeoutMs,
        fetchImpl,
      }),
      createGeminiProvider({
        name: "gemini-flash-lite",
        apiKey: config.GEMINI_API_KEY,
        model: config.GEMINI_FLASH_LITE_MODEL,
        timeoutMs,
        fetchImpl,
      }),
    );
  }
  if (config.OPENAI_COMPATIBLE_API_KEY) {
    providers.push(
      createOpenAiCompatibleProvider({
        name: "openai-compatible",
        baseUrl: config.OPENAI_COMPATIBLE_BASE_URL,
        apiKey: config.OPENAI_COMPATIBLE_API_KEY,
        model: config.OPENAI_COMPATIBLE_MODEL,
        timeoutMs: config.LLM_REQUEST_TIMEOUT_MS,
        fetchImpl,
      }),
    );
  }
  return createFallbackLlmChain(providers);
}
