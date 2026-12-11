import {
  findBodyFontSize,
  LARGER_THAN_BODY_RATIO,
  roundFontSizeToHalfPoint,
} from "./font-sizes.js";
import type { TextLine } from "./pdf-text-types.js";

/** A line is a heading candidate when its text is at least this much larger than body text. */
const MIN_HEADING_SIZE_RATIO = LARGER_THAN_BODY_RATIO;
const MAX_HEADING_CHARACTERS = 120;
const MAX_HEADING_LEVELS = 3;

function isHeadingShaped(line: TextLine, bodyFontSize: number): boolean {
  return (
    line.segments.length === 1 &&
    line.fontSize >= bodyFontSize * MIN_HEADING_SIZE_RATIO &&
    line.text.length <= MAX_HEADING_CHARACTERS &&
    /\p{L}/u.test(line.text) &&
    !/[.,;:]$/.test(line.text)
  );
}

/**
 * Maps each heading-sized font size to a level: the largest size is level 1. Returns a lookup
 * that gives a line's heading level, or null for body text.
 */
export function createHeadingLevelLookup(lines: TextLine[]): (line: TextLine) => number | null {
  const bodyFontSize = findBodyFontSize(lines);
  const headingSizes = [
    ...new Set(
      lines
        .filter((line) => isHeadingShaped(line, bodyFontSize))
        .map((line) => roundFontSizeToHalfPoint(line.fontSize)),
    ),
  ].sort((larger, smaller) => smaller - larger);

  return (line) => {
    if (!isHeadingShaped(line, bodyFontSize)) return null;
    const rank = headingSizes.indexOf(roundFontSizeToHalfPoint(line.fontSize));
    return rank === -1 ? null : Math.min(rank + 1, MAX_HEADING_LEVELS);
  };
}
