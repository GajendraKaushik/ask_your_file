import { RRF_CONSTANT } from "./retrieval-settings.js";

/** One candidate with its 1-based rank in each list, or null when the list didn't return it. */
interface RankedCandidate {
  chunkId: string;
  vectorRank: number | null;
  keywordRank: number | null;
}

interface FusedCandidate {
  chunkId: string;
  score: number;
}

/**
 * Reciprocal rank fusion: each list contributes 1 / (constant + rank). A candidate found by both
 * searches outranks one found by a single search at the same rank, which is what we want when
 * meaning and exact wording agree.
 */
export function fuseRankingsWithRrf(candidates: RankedCandidate[]): FusedCandidate[] {
  return candidates
    .map((candidate) => ({
      chunkId: candidate.chunkId,
      score: reciprocal(candidate.vectorRank) + reciprocal(candidate.keywordRank),
    }))
    .sort((a, b) => b.score - a.score);
}

function reciprocal(rank: number | null): number {
  return rank === null ? 0 : 1 / (RRF_CONSTANT + rank);
}
