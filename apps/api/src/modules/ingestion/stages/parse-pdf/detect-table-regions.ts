import type { TextLine } from "./pdf-text-types.js";

/** A header row plus at least two data rows. */
const MIN_TABLE_ROWS = 3;
/** Cells line up when their left or right edges are within this share of the page width. */
const ALIGNMENT_TOLERANCE = 0.02;
/** Rows of one table are never further apart than this many font sizes. */
const MAX_ROW_GAP = 2.5;

export interface TableRegion {
  /** Index of the first line of the table within the page's lines. */
  firstLineIndex: number;
  lineCount: number;
  rows: string[][];
}

function areColumnsAligned(upper: TextLine, lower: TextLine, tolerance: number): boolean {
  if (upper.segments.length < 2 || upper.segments.length !== lower.segments.length) return false;
  return upper.segments.every((upperCell, index) => {
    const lowerCell = lower.segments[index];
    if (!lowerCell) return false;
    const isLeftAligned = Math.abs(upperCell.x - lowerCell.x) <= tolerance;
    const isRightAligned = Math.abs(upperCell.right - lowerCell.right) <= tolerance;
    return isLeftAligned || isRightAligned;
  });
}

function isCloseBelow(upper: TextLine, lower: TextLine): boolean {
  return lower.top - upper.bottom <= MAX_ROW_GAP * Math.max(upper.fontSize, lower.fontSize);
}

/**
 * Finds runs of consecutive lines whose cells share column positions. Tables are recognised by
 * layout, not by ruling lines, which many PDFs don't have.
 */
export function detectTableRegions(lines: TextLine[], pageWidth: number): TableRegion[] {
  const tolerance = ALIGNMENT_TOLERANCE * pageWidth;
  const regions: TableRegion[] = [];
  let runStart = 0;

  const closeRun = (runEnd: number) => {
    const runLines = lines.slice(runStart, runEnd);
    if (runLines.length >= MIN_TABLE_ROWS) {
      regions.push({
        firstLineIndex: runStart,
        lineCount: runLines.length,
        rows: runLines.map((line) => line.segments.map((segment) => segment.text)),
      });
    }
    runStart = runEnd;
  };

  for (let index = 1; index <= lines.length; index += 1) {
    const upper = lines[index - 1];
    const lower = lines[index];
    const continuesRun =
      upper !== undefined &&
      lower !== undefined &&
      areColumnsAligned(upper, lower, tolerance) &&
      isCloseBelow(upper, lower);
    if (!continuesRun) closeRun(index);
  }
  return regions;
}
