import type { TextLine } from "./pdf-text-types.js";

/** Groups sizes that differ only by rounding, e.g. 10.98 and 11.02 points. */
export function roundFontSizeToHalfPoint(fontSize: number): number {
  return Math.round(fontSize * 2) / 2;
}

/** Heading and running-head sizes are judged against body text: this ratio marks "larger". */
export const LARGER_THAN_BODY_RATIO = 1.15;

/** The font size used for the most characters in the document. */
export function findBodyFontSize(lines: TextLine[]): number {
  const charactersBySize = new Map<number, number>();
  for (const line of lines) {
    const size = roundFontSizeToHalfPoint(line.fontSize);
    charactersBySize.set(size, (charactersBySize.get(size) ?? 0) + line.text.length);
  }
  let bodySize = 0;
  let mostCharacters = -1;
  for (const [size, characters] of charactersBySize) {
    if (characters > mostCharacters) [bodySize, mostCharacters] = [size, characters];
  }
  return bodySize;
}
