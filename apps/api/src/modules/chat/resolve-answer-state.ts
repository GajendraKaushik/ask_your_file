import type { AnswerState, VerifiedClaim } from "@cwyd/shared";

interface AnswerStateInput {
  claims: VerifiedClaim[];
  modelSaysConflicting: boolean;
  missingAspects: string | null;
}

/**
 * Decides the answer state from the claims that survived verification, never from the model's word
 * alone: no verified claim means not_found, and "conflicting" needs two different documents.
 */
export function resolveAnswerState({
  claims,
  modelSaysConflicting,
  missingAspects,
}: AnswerStateInput): AnswerState {
  if (claims.length === 0) return "not_found";
  const documentCount = new Set(claims.map((claim) => claim.documentId)).size;
  if (modelSaysConflicting && documentCount >= 2) return "conflicting";
  if (missingAspects) return "partial";
  return "answered";
}
