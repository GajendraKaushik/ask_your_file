import { SUFFICIENT_EVIDENCE_SCORE, WEAK_EVIDENCE_SCORE } from "./retrieval-settings.js";

export const EVIDENCE_STRENGTHS = ["sufficient", "weak", "none"] as const;
export type EvidenceStrength = (typeof EVIDENCE_STRENGTHS)[number];

/** Grades the best reranker score. "none" means the answer pipeline must not generate anything. */
export function assessEvidenceStrength(topScore: number | null): EvidenceStrength {
  if (topScore === null) return "none";
  if (topScore >= SUFFICIENT_EVIDENCE_SCORE) return "sufficient";
  if (topScore >= WEAK_EVIDENCE_SCORE) return "weak";
  return "none";
}
