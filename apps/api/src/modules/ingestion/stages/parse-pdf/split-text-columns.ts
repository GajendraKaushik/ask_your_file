import { detectTableRegions } from "./detect-table-regions.js";
import type { LineSegment, PdfPageLines, TextLine } from "./pdf-text-types.js";

/** The gutter between two text columns is searched for in this middle band of the page. */
const GUTTER_SEARCH_START = 0.35;
const GUTTER_SEARCH_END = 0.65;
const GUTTER_SEARCH_STEP_POINTS = 2;
/** Full-width titles may cross the gutter; more crossings than this means one column. */
const MAX_GUTTER_CROSSING_SHARE = 0.2;
const MIN_LINES_PER_COLUMN = 2;
/** Prose columns have long segments. A page that holds a table is never split into columns. */
const MIN_COLUMN_SEGMENT_CHARACTERS = 25;

function crossesGutter(segment: LineSegment, gutterX: number): boolean {
  return segment.x < gutterX && segment.right > gutterX;
}

function medianTextLength(segments: LineSegment[]): number {
  const lengths = segments.map((segment) => segment.text.length).sort((a, b) => a - b);
  return lengths[Math.floor(lengths.length / 2)] ?? 0;
}

/** The centre of the widest run of positions crossed by the fewest segments. */
function findLeastCrossedPosition(segments: LineSegment[], pageWidth: number): number {
  const positions: number[] = [];
  for (
    let x = pageWidth * GUTTER_SEARCH_START;
    x <= pageWidth * GUTTER_SEARCH_END;
    x += GUTTER_SEARCH_STEP_POINTS
  ) {
    positions.push(x);
  }
  const crossings = positions.map(
    (x) => segments.filter((segment) => crossesGutter(segment, x)).length,
  );
  const fewest = Math.min(...crossings);

  let best = { start: 0, length: 0 };
  let runStart = -1;
  crossings.forEach((count, index) => {
    if (count === fewest && runStart === -1) runStart = index;
    const runEnds = count !== fewest || index === crossings.length - 1;
    if (runStart !== -1 && runEnds) {
      const runEnd = count === fewest ? index : index - 1;
      if (runEnd - runStart + 1 > best.length)
        best = { start: runStart, length: runEnd - runStart + 1 };
      runStart = -1;
    }
  });
  return positions[best.start + Math.floor((best.length - 1) / 2)] ?? pageWidth / 2;
}

/** Finds the empty vertical band between two prose columns, or null for a one-column page. */
function findColumnGutter(page: PdfPageLines): number | null {
  const segments = page.lines.flatMap((line) => line.segments);
  if (segments.length === 0) return null;
  const x = findLeastCrossedPosition(segments, page.width);
  const left = segments.filter((segment) => segment.right <= x);
  const right = segments.filter((segment) => segment.x >= x);
  const crossing = segments.length - left.length - right.length;
  const isTwoColumn =
    crossing <= segments.length * MAX_GUTTER_CROSSING_SHARE &&
    left.length >= MIN_LINES_PER_COLUMN &&
    right.length >= MIN_LINES_PER_COLUMN &&
    medianTextLength(left) >= MIN_COLUMN_SEGMENT_CHARACTERS &&
    medianTextLength(right) >= MIN_COLUMN_SEGMENT_CHARACTERS;
  return isTwoColumn ? x : null;
}

function toLineOfSegments(line: TextLine, segments: LineSegment[]): TextLine {
  return {
    ...line,
    text: segments.map((segment) => segment.text).join(" "),
    x: Math.min(...segments.map((segment) => segment.x)),
    right: Math.max(...segments.map((segment) => segment.right)),
    fontSize: Math.max(...segments.map((segment) => segment.fontSize)),
    segments,
  };
}

/**
 * Re-reads a two-column page as the left column, then the right. Lines that cross the gutter,
 * such as a full-width title, stay where they are and separate the column runs around them.
 */
export function splitTextColumns(page: PdfPageLines): PdfPageLines {
  const gutterX = findColumnGutter(page);
  if (gutterX === null) return page;
  if (detectTableRegions(page.lines, page.width).length > 0) return page;

  const lines: TextLine[] = [];
  let leftColumn: TextLine[] = [];
  let rightColumn: TextLine[] = [];
  const flushColumns = () => {
    lines.push(...leftColumn, ...rightColumn);
    leftColumn = [];
    rightColumn = [];
  };

  for (const line of page.lines) {
    if (line.segments.some((segment) => crossesGutter(segment, gutterX))) {
      flushColumns();
      lines.push(line);
      continue;
    }
    const leftSegments = line.segments.filter((segment) => segment.right <= gutterX);
    const rightSegments = line.segments.filter((segment) => segment.x >= gutterX);
    if (leftSegments.length > 0) leftColumn.push(toLineOfSegments(line, leftSegments));
    if (rightSegments.length > 0) rightColumn.push(toLineOfSegments(line, rightSegments));
  }
  flushColumns();
  return { ...page, lines };
}
