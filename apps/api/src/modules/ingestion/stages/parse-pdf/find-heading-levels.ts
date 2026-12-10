import type { TextLine } from "./pdf-text-types.js";

/** A line is a heading candidate when its text is at least this much larger than body text. */
const MIN_HEADING_SIZE_RATIO = 1.15;
const MAX_HEADING_CHARACTERS = 120;
const MAX_HEADING_LEVELS = 3;

/** The font size used for the most characters in the document. */
export function findBodyFontSize(lines: TextLine[]): number {
  const charactersBySize = new Map<number, number>();
  for (const line of lines) {
    const size = Math.round(line.fontSize * 2) / 2;
    charactersBySize.set(size, (charactersBySize.get(size) ?? 0) + line.text.length);
  }
  let bodySize = 0;
  let mostCharacters = -1;
  for (const [size, characters] of charactersBySize) {
    if (characters > mostCharacters) [bodySize, mostCharacters] = [size, characters];
  }
  return bodySize;
}

function isHeadingShaped(line: TextLine, bodyFontSize: number): boolean {
  return (
    line.segments.length === 1 &&
    line.fontSize >= bodyFontSize * MIN_HEADING_SIZE_RATIO &&
    line.text.length <= MAX_HEADING_CHARACTERS &&
    !/[.,;:]$/.test(line.text)
  );
}

/**
 * Maps each heading-sized font size to a level: the largest size is level 1. Returns a lookup
 * that gives a line's heading level, or null for body text.
 */
export function createHeadingLevelLookup(
  lines: TextLine[],
  bodyFontSize: number,
): (line: TextLine) => number | null {
  const headingSizes = [
    ...new Set(
      lines
        .filter((line) => isHeadingShaped(line, bodyFontSize))
        .map((line) => Math.round(line.fontSize * 2) / 2),
    ),
  ].sort((larger, smaller) => smaller - larger);

  return (line) => {
    if (!isHeadingShaped(line, bodyFontSize)) return null;
    const rank = headingSizes.indexOf(Math.round(line.fontSize * 2) / 2);
    return rank === -1 ? null : Math.min(rank + 1, MAX_HEADING_LEVELS);
  };
}
