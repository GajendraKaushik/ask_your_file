import type { LineSegment, TextLine } from "./pdf-text-types.js";

/** A header row plus at least two data rows. */
const MIN_TABLE_ROWS = 3;
/** Cells belong to a column when they overlap it or come within this share of the page width. */
const COLUMN_TOLERANCE = 0.01;
/** Rows of one table are never further apart than this many font sizes. */
const MAX_ROW_GAP = 2.5;
/** A row may leave at most this many cells empty and still belong to the table. */
const MAX_EMPTY_CELLS_PER_ROW = 1;
/** "1.", "a)", "iv.", "•": a first column made only of these is a list, not a table. */
const LIST_MARKER = /^(\d{1,3}|[a-z]|[ivxlc]{1,5})[.)]$|^[•▪◦*\-–]$/i;

export interface TableRegion {
  /** Index of the first line of the table within the page's lines. */
  firstLineIndex: number;
  lineCount: number;
  rows: string[][];
}

interface ColumnRange {
  x: number;
  right: number;
}

function overlapWidth(segment: LineSegment, column: ColumnRange, tolerance: number): number {
  return (
    Math.min(segment.right, column.right + tolerance) - Math.max(segment.x, column.x - tolerance)
  );
}

/** The column each segment falls in, left to right, or null when the line doesn't fit the grid. */
function matchSegmentsToColumns(
  segments: LineSegment[],
  columns: ColumnRange[],
  tolerance: number,
): number[] | null {
  const indices: number[] = [];
  for (const segment of segments) {
    let bestIndex = -1;
    let bestOverlap = 0;
    columns.forEach((column, index) => {
      const overlap = overlapWidth(segment, column, tolerance);
      if (overlap > bestOverlap) [bestIndex, bestOverlap] = [index, overlap];
    });
    const previous = indices.at(-1) ?? -1;
    if (bestIndex <= previous) return null;
    indices.push(bestIndex);
  }
  return indices;
}

function widenColumns(
  columns: ColumnRange[],
  segments: LineSegment[],
  indices: number[],
): ColumnRange[] {
  return columns.map((column, index) => {
    const segment = segments[indices.indexOf(index)];
    return segment
      ? { x: Math.min(column.x, segment.x), right: Math.max(column.right, segment.right) }
      : column;
  });
}

function toCells(line: TextLine, columns: ColumnRange[], tolerance: number): string[] {
  const cells = columns.map(() => "");
  const indices = matchSegmentsToColumns(line.segments, columns, tolerance) ?? [];
  line.segments.forEach((segment, position) => {
    const index = indices[position];
    if (index !== undefined) cells[index] = segment.text;
  });
  return cells;
}

function isCloseBelow(upper: TextLine, lower: TextLine): boolean {
  return lower.top - upper.bottom <= MAX_ROW_GAP * Math.max(upper.fontSize, lower.fontSize);
}

function isList(rows: string[][]): boolean {
  return rows.every((row) => LIST_MARKER.test(row[0] ?? ""));
}

/**
 * Finds runs of consecutive lines whose cells share column positions. Tables are recognised by
 * layout, not by ruling lines, which many PDFs don't have. Cells may be left-, right- or
 * centre-aligned and a row may leave a cell empty.
 */
export function detectTableRegions(lines: TextLine[], pageWidth: number): TableRegion[] {
  const tolerance = COLUMN_TOLERANCE * pageWidth;
  const regions: TableRegion[] = [];
  let runStart = 0;
  let columns: ColumnRange[] = [];

  const closeRun = (runEnd: number) => {
    const runLines = lines.slice(runStart, runEnd);
    const rows = runLines.map((line) => toCells(line, columns, tolerance));
    if (runLines.length >= MIN_TABLE_ROWS && !isList(rows)) {
      regions.push({ firstLineIndex: runStart, lineCount: runLines.length, rows });
    }
  };
  const startRun = (index: number) => {
    runStart = index;
    const line = lines[index];
    columns =
      line && line.segments.length >= 2
        ? line.segments.map((segment) => ({ x: segment.x, right: segment.right }))
        : [];
  };

  startRun(0);
  for (let index = 1; index <= lines.length; index += 1) {
    const upper = lines[index - 1];
    const lower = lines[index];
    const indices =
      upper && lower && columns.length >= 2 && isCloseBelow(upper, lower)
        ? matchSegmentsToColumns(lower.segments, columns, tolerance)
        : null;
    const fitsGrid =
      indices !== null &&
      lower !== undefined &&
      lower.segments.length >= 2 &&
      indices.length >= columns.length - MAX_EMPTY_CELLS_PER_ROW;
    if (fitsGrid && lower) {
      columns = widenColumns(columns, lower.segments, indices);
    } else {
      closeRun(index);
      startRun(index);
    }
  }
  return regions;
}
