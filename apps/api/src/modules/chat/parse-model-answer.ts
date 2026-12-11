import { z } from "zod";
import { MAX_CLAIMS_PER_ANSWER } from "./chat-settings.js";

const modelClaimSchema = z.object({
  chunkId: z.uuid(),
  quote: z.string().trim().min(1),
  text: z.string().trim().min(1),
});

/** The model's free-text summary is deliberately absent: the user sees only text tied to verified quotes. */
const modelAnswerSchema = z.object({
  conflicting: z.boolean().default(false),
  missingAspects: z.string().trim().nullable().default(null),
  claims: z.array(modelClaimSchema),
});

export type ModelAnswer = z.infer<typeof modelAnswerSchema>;
export type ModelClaim = z.infer<typeof modelClaimSchema>;

const CODE_FENCE_PATTERN = /^```(?:json)?\s*|\s*```$/g;

/** Throws when the reply is not the expected JSON, which lets the chain ask for a repair. Extra claims are cut. */
export function parseModelAnswer(text: string): ModelAnswer {
  const json = text.trim().replace(CODE_FENCE_PATTERN, "");
  const parsed = modelAnswerSchema.parse(JSON.parse(json));
  return { ...parsed, claims: parsed.claims.slice(0, MAX_CLAIMS_PER_ANSWER) };
}
