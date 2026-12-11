/**
 * Retrieval knobs. The thresholds are provisional until the evaluation harness (CWYD-022) sweeps
 * them; change them there, with eval/report.md, never by feel.
 */

/** Candidates taken from each search (vector and full-text) before fusion. */
export const CANDIDATES_PER_SEARCH = 20;
/** The usual RRF constant: it damps the advantage of rank 1 over rank 2. */
export const RRF_CONSTANT = 60;
/** Fused candidates sent to the reranker; the cross-encoder is the slow step. */
export const RERANK_POOL_SIZE = 20;
/** Passages handed to the answer pipeline. */
export const FINAL_PASSAGE_COUNT = 6;
/** Cross-encoder logits: the top passage must reach these to count as sufficient or weak evidence. */
export const SUFFICIENT_EVIDENCE_SCORE = 0;
export const WEAK_EVIDENCE_SCORE = -12;
/** bge asks queries, not passages, to carry this instruction for retrieval. */
export const QUERY_INSTRUCTION = "Represent this sentence for searching relevant passages: ";
