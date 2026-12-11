import { diceSimilarity } from "../../core/similarity/dice-similarity.js";
import { estimateMinHashSimilarity } from "../../core/similarity/minhash.js";

/** Text must be this alike before a document is offered as a version of another. */
const LIKELY_VERSION_TEXT_THRESHOLD = 0.6;
/** Titles must match too, so two different documents with shared boilerplate are not joined. */
const LIKELY_VERSION_TITLE_THRESHOLD = 0.5;

export interface VersionCandidate {
  documentId: string;
  title: string;
  createdAt: string;
  signature: number[];
}

/** Drops the file extension and everything but letters and digits, so "Policy v2.pdf" compares as "policy v2". */
export function normaliseTitleForComparison(title: string): string {
  return title
    .replace(/\.[a-z0-9]{1,5}$/i, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

/**
 * The earlier document that the newest one most likely replaces: its title and text must both be alike
 * enough. Documents the user already decided about are never offered again.
 */
export function findLikelyPreviousVersion(
  newest: VersionCandidate,
  others: VersionCandidate[],
  excludedDocumentIds: ReadonlySet<string>,
): VersionCandidate | null {
  const newestTitle = normaliseTitleForComparison(newest.title);
  let best: { candidate: VersionCandidate; textSimilarity: number } | null = null;
  for (const candidate of others) {
    if (!isOfferable(candidate, newest, excludedDocumentIds)) continue;
    const titleSimilarity = diceSimilarity(
      newestTitle,
      normaliseTitleForComparison(candidate.title),
    );
    if (titleSimilarity < LIKELY_VERSION_TITLE_THRESHOLD) continue;
    const textSimilarity = estimateMinHashSimilarity(newest.signature, candidate.signature);
    if (textSimilarity < LIKELY_VERSION_TEXT_THRESHOLD) continue;
    if (!best || textSimilarity > best.textSimilarity) best = { candidate, textSimilarity };
  }
  return best?.candidate ?? null;
}

function isOfferable(
  candidate: VersionCandidate,
  newest: VersionCandidate,
  excludedDocumentIds: ReadonlySet<string>,
): boolean {
  return (
    candidate.documentId !== newest.documentId &&
    !excludedDocumentIds.has(candidate.documentId) &&
    Date.parse(candidate.createdAt) < Date.parse(newest.createdAt)
  );
}
