import type { ParsedBlock } from "../../parsed-document.js";

/**
 * Zero-width space, word joiner, byte-order mark and the Unicode tag block. Zero-width joiner and
 * non-joiner are kept: Persian, Devanagari and emoji sequences need them to render correctly.
 */
const INVISIBLE_CHARACTER_PATTERN = /[\u200B\u2060\uFEFF\u{E0000}-\u{E007F}]/gu;

interface Removal {
  index: number;
  length: number;
}

/** Where an offset in the original text lands once the removed characters are gone. */
function offsetAfterRemovals(offset: number, removals: Removal[]): number {
  const removedBefore = removals
    .filter((removal) => removal.index < offset)
    .reduce((total, removal) => total + removal.length, 0);
  return offset - removedBefore;
}

function removalsIn(text: string): Removal[] {
  return [...text.matchAll(INVISIBLE_CHARACTER_PATTERN)].map((match) => ({
    index: match.index,
    length: match[0].length,
  }));
}

/** Removes invisible characters from a text and reports how many were removed. */
export function stripInvisibleText(text: string): { text: string; removedCount: number } {
  return {
    text: text.replace(INVISIBLE_CHARACTER_PATTERN, ""),
    removedCount: removalsIn(text).length,
  };
}

/**
 * Removes invisible characters from a block: its text, its source spans (moved so each still
 * covers the same characters) and every table cell. Returns the block and how many were removed.
 */
export function stripInvisibleCharacters(block: ParsedBlock): {
  block: ParsedBlock;
  removedCount: number;
} {
  const removals = removalsIn(block.text);
  const cells = block.tableRows?.map((row) => row.map(stripInvisibleText));
  const cellRemovals = cells?.flat().reduce((total, cell) => total + cell.removedCount, 0) ?? 0;
  if (removals.length === 0 && cellRemovals === 0) return { block, removedCount: 0 };
  const spans = block.spans.map((span) => ({
    ...span,
    charStart: offsetAfterRemovals(span.charStart, removals),
    charEnd: offsetAfterRemovals(span.charEnd, removals),
  }));
  return {
    block: {
      ...block,
      text: block.text.replace(INVISIBLE_CHARACTER_PATTERN, ""),
      spans,
      tableRows: cells?.map((row) => row.map((cell) => cell.text)) ?? null,
    },
    removedCount: removals.length + cellRemovals,
  };
}
