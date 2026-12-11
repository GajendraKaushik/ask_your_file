import { SUFFICIENT_EVIDENCE_SCORE, WEAK_EVIDENCE_SCORE } from "./retrieval-settings.js";

export const EVIDENCE_STRENGTHS = ["sufficient", "weak", "none"] as const;
export type EvidenceStrength = (typeof EVIDENCE_STRENGTHS)[number];

/**
 * Grades the best reranker score. The weak threshold is the answer floor, so it is checked first: a score
 * below it is "none" whatever the sufficient threshold says, and the evaluation sweep relies on that.
 */
export function assessEvidenceStrength(topScore: number | null): EvidenceStrength {
  if (topScore === null || topScore < WEAK_EVIDENCE_SCORE) return "none";
  if (topScore >= SUFFICIENT_EVIDENCE_SCORE) return "sufficient";
  return "weak";
}
