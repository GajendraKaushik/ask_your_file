import { FUZZY_QUOTE_THRESHOLD } from "./chat-settings.js";

/** Case, Unicode form, punctuation and spacing are ignored, so "Clause 14.2(b)" matches "clause 14 2 b". */
function normaliseForComparison(text: string): string {
  return text
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[\p{P}\p{S}]+/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** True only when the quote appears in the chunk, exactly or with close enough similarity. */
export function verifyQuoteInChunk(quote: string, chunkContent: string): boolean {
  const needle = normaliseForComparison(quote);
  if (needle.length === 0) return false;
  const haystack = normaliseForComparison(chunkContent);
  if (haystack.includes(needle)) return true;
  return (
    keepsEveryNumber(needle, haystack) &&
    bestWindowSimilarity(needle, haystack) >= FUZZY_QUOTE_THRESHOLD
  );
}

/** A changed figure is a different fact even when the wording matches, so numbers must match exactly. */
function keepsEveryNumber(needle: string, haystack: string): boolean {
  const chunkTokens = new Set(haystack.split(" "));
  return (needle.match(/\b\d+\b/g) ?? []).every((number) => chunkTokens.has(number));
}

/** Slides a window the length of the quote across the chunk, sampling every eighth of a quote. */
function bestWindowSimilarity(needle: string, haystack: string): number {
  if (haystack.length <= needle.length) return diceSimilarity(needle, haystack);
  const step = Math.max(1, Math.floor(needle.length / 8));
  let best = 0;
  for (let start = 0; start + needle.length <= haystack.length; start += step) {
    best = Math.max(best, diceSimilarity(needle, haystack.slice(start, start + needle.length)));
  }
  return best;
}

/** Dice coefficient over character bigrams: 1 for identical text, 0 for no shared pairs. */
function diceSimilarity(first: string, second: string): number {
  const firstPairs = bigramCounts(first);
  const secondPairs = bigramCounts(second);
  let shared = 0;
  for (const [pair, count] of firstPairs) shared += Math.min(count, secondPairs.get(pair) ?? 0);
  const total = Math.max(first.length - 1, 0) + Math.max(second.length - 1, 0);
  return total === 0 ? 0 : (2 * shared) / total;
}

function bigramCounts(text: string): Map<string, number> {
  const counts = new Map<string, number>();
  for (let index = 0; index + 1 < text.length; index += 1) {
    const pair = text.slice(index, index + 2);
    counts.set(pair, (counts.get(pair) ?? 0) + 1);
  }
  return counts;
}
