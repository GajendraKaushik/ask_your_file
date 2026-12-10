import { findBodyFontSize } from "./find-body-font-size.js";
import type { PdfPageLines, TextLine } from "./pdf-text-types.js";

/** Lines within this share of the page height from the top or bottom may be running heads. */
const EDGE_ZONE = 0.08;
const MIN_PAGES_FOR_DETECTION = 3;
/** A line repeated on at least this share of pages is page furniture, not content. */
const MIN_REPEAT_SHARE = 0.5;
/** Running heads are set at body size or smaller; anything this much larger is a heading. */
const MAX_RUNNING_HEAD_SIZE_RATIO = 1.15;

/** "Page 3 of 10" and "Page 4 of 10" share one signature. */
function toRepeatSignature(line: TextLine): string {
  return line.text.toLowerCase().replace(/\d+/g, "#").replace(/\s+/g, " ").trim();
}

function isInEdgeZone(line: TextLine, pageHeight: number): boolean {
  return line.top < pageHeight * EDGE_ZONE || line.bottom > pageHeight * (1 - EDGE_ZONE);
}

export function removeRepeatedHeadersAndFooters(pages: PdfPageLines[]): PdfPageLines[] {
  if (pages.length < MIN_PAGES_FOR_DETECTION) return pages;

  const pagesBySignature = new Map<string, Set<number>>();
  for (const page of pages) {
    for (const line of page.lines.filter((candidate) => isInEdgeZone(candidate, page.height))) {
      const signature = toRepeatSignature(line);
      const pageNumbers = pagesBySignature.get(signature) ?? new Set<number>();
      pageNumbers.add(page.pageNumber);
      pagesBySignature.set(signature, pageNumbers);
    }
  }

  const minimumPages = Math.max(MIN_PAGES_FOR_DETECTION, Math.ceil(pages.length * MIN_REPEAT_SHARE));
  const bodyFontSize = findBodyFontSize(pages.flatMap((page) => page.lines));
  const maxRunningHeadFontSize = bodyFontSize * MAX_RUNNING_HEAD_SIZE_RATIO;
  const isRunningHead = (line: TextLine, pageHeight: number) =>
    isInEdgeZone(line, pageHeight) &&
    line.fontSize <= maxRunningHeadFontSize &&
    (pagesBySignature.get(toRepeatSignature(line))?.size ?? 0) >= minimumPages;

  return pages.map((page) => ({
    ...page,
    lines: page.lines.filter((line) => !isRunningHead(line, page.height)),
  }));
}
