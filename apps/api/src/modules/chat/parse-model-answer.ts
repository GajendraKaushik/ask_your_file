import { z } from "zod";
import { MAX_CLAIMS_PER_ANSWER } from "./chat-settings.js";

const modelClaimSchema = z.object({
  chunkId: z.uuid(),
  quote: z.string().trim().min(1),
  text: z.string().trim().min(1),
});

const modelAnswerSchema = z.object({
  summary: z.string().trim().min(1),
  conflicting: z.boolean(),
  missingAspects: z.string().trim().nullable(),
  claims: z.array(modelClaimSchema).max(MAX_CLAIMS_PER_ANSWER),
});

export type ModelAnswer = z.infer<typeof modelAnswerSchema>;
export type ModelClaim = z.infer<typeof modelClaimSchema>;

const CODE_FENCE_PATTERN = /^```(?:json)?\s*|\s*```$/g;

/** Throws when the reply is not the expected JSON, which lets the chain ask for a repair. */
export function parseModelAnswer(text: string): ModelAnswer {
  const json = text.trim().replace(CODE_FENCE_PATTERN, "");
  return modelAnswerSchema.parse(JSON.parse(json));
}
