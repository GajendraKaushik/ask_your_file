import type { PdfPageLines, TextLine } from "./pdf-text-types.js";

/** Share of a page's lines that must be split in two for the page to count as two-column. */
const MIN_TWO_COLUMN_LINE_SHARE = 0.5;
/** Prose columns have long segments; table cells are short. */
const MIN_COLUMN_SEGMENT_CHARACTERS = 25;

function toColumnLine(line: TextLine, segmentIndex: number): TextLine {
  const segment = line.segments[segmentIndex] ?? { text: "", x: line.x, right: line.right };
  return { ...line, text: segment.text, x: segment.x, right: segment.right, segments: [segment] };
}

/**
 * Two-column layouts put both columns on one visual line. When most lines have two long
 * segments split around the middle, the page is re-read as the left column, then the right.
 */
export function splitTextColumns(page: PdfPageLines): PdfPageLines {
  const middle = page.width / 2;
  const isColumnPair = (line: TextLine) =>
    line.segments.length === 2 &&
    (line.segments[0]?.right ?? middle) <= middle * 1.1 &&
    (line.segments[1]?.x ?? 0) >= middle * 0.9 &&
    line.segments.every((segment) => segment.text.length >= MIN_COLUMN_SEGMENT_CHARACTERS);

  const columnPairCount = page.lines.filter(isColumnPair).length;
  if (page.lines.length === 0 || columnPairCount / page.lines.length < MIN_TWO_COLUMN_LINE_SHARE) {
    return page;
  }

  const leftColumn = page.lines.flatMap((line) =>
    line.segments.length === 2 ? [toColumnLine(line, 0)] : line.x < middle ? [line] : [],
  );
  const rightColumn = page.lines.flatMap((line) =>
    line.segments.length === 2 ? [toColumnLine(line, 1)] : line.x >= middle ? [line] : [],
  );
  return { ...page, lines: [...leftColumn, ...rightColumn] };
}
