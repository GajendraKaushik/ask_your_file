import { FUZZY_QUOTE_THRESHOLD } from "./chat-settings.js";

/** Words that flip a statement's meaning; a quote that drops or adds one is a different claim. */
const NEGATION_TOKENS = new Set([
  "not",
  "no",
  "never",
  "nor",
  "none",
  "neither",
  "without",
  "cannot",
  "cant",
  "dont",
  "doesn",
  "didn",
  "isn",
  "aren",
  "wasn",
  "weren",
  "won",
  "wouldn",
  "shouldn",
  "couldn",
  "nothing",
  "nobody",
]);

export interface QuoteRange {
  charStart: number;
  charEnd: number;
}

/**
 * Case, Unicode form, punctuation and spacing are ignored, so "Clause 14.2(b)" matches "clause 14 2 b".
 * Quotes and chunks go through the same rules, so a match in one is a match in the other.
 */
export function normaliseForComparison(text: string): string {
  return normaliseWithRawOffsets(text).text;
}

/** Every exact, whole-word occurrence of the quote in the raw chunk text. Empty when it only matches fuzzily. */
export function locateQuoteRanges(quote: string, chunkContent: string): QuoteRange[] {
  const needle = normaliseForComparison(quote);
  if (needle.length === 0) return [];
  const normalised = normaliseWithRawOffsets(chunkContent);
  const padded = ` ${normalised.text} `;
  const pattern = ` ${needle} `;
  const ranges: QuoteRange[] = [];
  for (let at = padded.indexOf(pattern); at >= 0; at = padded.indexOf(pattern, at + 1)) {
    const textEnd = at + needle.length;
    ranges.push({
      charStart: normalised.rawStarts[at] ?? 0,
      charEnd: normalised.rawEnds[textEnd - 1] ?? 0,
    });
  }
  return ranges;
}

interface NormalisedWithOffsets {
  text: string;
  rawStarts: number[];
  rawEnds: number[];
}

/** The comparison rules, one character at a time, recording where each kept character came from. */
function normaliseWithRawOffsets(raw: string): NormalisedWithOffsets {
  const result: NormalisedWithOffsets = { text: "", rawStarts: [], rawEnds: [] };
  let lastWasSpace = true;
  let rawIndex = 0;
  for (const char of raw) {
    const rawEnd = rawIndex + char.length;
    for (const piece of char.normalize("NFKC").toLowerCase()) {
      const isSeparator = /[\p{P}\p{S}\s]/u.test(piece);
      if (isSeparator && lastWasSpace) continue;
      result.text += isSeparator ? " " : piece;
      result.rawStarts.push(rawIndex);
      result.rawEnds.push(rawEnd);
      lastWasSpace = isSeparator;
    }
    rawIndex = rawEnd;
  }
  if (result.text.endsWith(" ")) {
    result.text = result.text.slice(0, -1);
    result.rawStarts.pop();
    result.rawEnds.pop();
  }
  return result;
}

/** True only when the quote appears in the chunk, as whole words, or with close similarity and the same figures and negations. */
export function verifyQuoteInChunk(quote: string, chunkContent: string): boolean {
  const needle = normaliseForComparison(quote);
  if (needle.length === 0) return false;
  const haystack = normaliseForComparison(chunkContent);
  if (` ${haystack} `.includes(` ${needle} `)) return true;
  return bestWindowSimilarity(needle, haystack) >= FUZZY_QUOTE_THRESHOLD;
}

/** Slides a window the length of the quote across the chunk, sampling every eighth of a quote. */
function bestWindowSimilarity(needle: string, haystack: string): number {
  const size = Math.min(needle.length, haystack.length);
  const step = Math.max(1, Math.floor(size / 8));
  let best = 0;
  for (let start = 0; start + size <= haystack.length; start += step) {
    const window = haystack.slice(start, start + size);
    if (windowKeepsFactsOf(needle, window, haystack, start)) {
      best = Math.max(best, diceSimilarity(needle, window));
    }
  }
  return best;
}

/** Figures and negations are compared on whole words inside the window, never on the chunk as a whole. */
function windowKeepsFactsOf(
  needle: string,
  window: string,
  haystack: string,
  start: number,
): boolean {
  const windowTokens = wholeWordsIn(window, haystack, start);
  const needleTokens = needle.split(" ");
  const figuresKept = needleTokens.filter(hasDigit).every((token) => windowTokens.includes(token));
  return figuresKept && negationsOf(needleTokens) === negationsOf(windowTokens);
}

/** Drops the first or last word of a window when the window cut it mid-word. */
function wholeWordsIn(window: string, haystack: string, start: number): string[] {
  const words = window.split(" ").filter(Boolean);
  const endsAt = start + window.length;
  if (start > 0 && haystack[start - 1] !== " ") words.shift();
  if (endsAt < haystack.length && haystack[endsAt] !== " ") words.pop();
  return words;
}

function hasDigit(token: string): boolean {
  return /\d/.test(token);
}

function negationsOf(tokens: string[]): string {
  return tokens
    .filter((token) => NEGATION_TOKENS.has(token))
    .sort()
    .join(" ");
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
