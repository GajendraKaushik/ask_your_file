import type { TextLine } from "./pdf-text-types.js";

/** Lines within this share of the page height from the top or bottom are running heads or footers. */
const EDGE_ZONE_SHARE = 0.08;

export function isInEdgeZone(line: TextLine, pageHeight: number): boolean {
  return (
    line.top < pageHeight * EDGE_ZONE_SHARE || line.bottom > pageHeight * (1 - EDGE_ZONE_SHARE)
  );
}
