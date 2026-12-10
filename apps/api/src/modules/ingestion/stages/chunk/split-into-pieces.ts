import { sliceLocatedText, type LocatedText } from "./located-text.js";

const SENTENCE_END = /[.!?]["')\]]?\s+/g;

/** Character positions where a sentence ends and the next one starts. */
function findSentenceBoundaries(text: string): number[] {
  return [...text.matchAll(SENTENCE_END)].map((match) => (match.index ?? 0) + match[0].length);
}

function findLastBoundaryAtOrBefore(boundaries: number[], limit: number, minimum: number): number | null {
  const candidates = boundaries.filter((boundary) => boundary > minimum && boundary <= limit);
  return candidates.at(-1) ?? null;
}

/**
 * Cuts text that is too long for one chunk into pieces of at most `maxCharacters`, preferring
 * sentence ends, then spaces, and only as a last resort the middle of a word.
 */
export function splitIntoPieces(source: LocatedText, maxCharacters: number): LocatedText[] {
  const sentenceBoundaries = findSentenceBoundaries(source.text);
  const pieces: LocatedText[] = [];
  let start = 0;
  while (start < source.text.length) {
    const limit = start + maxCharacters;
    if (limit >= source.text.length) {
      pieces.push(sliceLocatedText(source, start, source.text.length));
      break;
    }
    const lastSpace = source.text.lastIndexOf(" ", limit);
    const end =
      findLastBoundaryAtOrBefore(sentenceBoundaries, limit, start) ??
      (lastSpace > start ? lastSpace + 1 : limit);
    pieces.push(sliceLocatedText(source, start, end));
    start = end;
  }
  return pieces.map((piece) => trimLocatedText(piece)).filter((piece) => piece.text.length > 0);
}

/** Removes surrounding whitespace while keeping span offsets aligned with the text. */
export function trimLocatedText(source: LocatedText): LocatedText {
  const leading = source.text.length - source.text.trimStart().length;
  const trimmedLength = source.text.trim().length;
  return sliceLocatedText(source, leading, leading + trimmedLength);
}
