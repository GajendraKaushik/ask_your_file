import type { LineSegment, PdfPageText, PositionedTextItem, TextLine } from "./pdf-text-types.js";

/** Items whose vertical centres are this many font sizes apart still share a line. */
const SAME_LINE_TOLERANCE = 0.5;
/** A horizontal gap wider than this many font sizes separates words. */
const WORD_GAP = 0.15;
/** A gap wider than this many font sizes separates cells or text columns. */
const SEGMENT_GAP = 1.5;

function verticalCentre(item: PositionedTextItem): number {
  return item.top + item.height / 2;
}

function joinItemsIntoSegments(itemsLeftToRight: PositionedTextItem[]): LineSegment[] {
  const segments: LineSegment[] = [];
  let previous: PositionedTextItem | undefined;
  for (const item of itemsLeftToRight) {
    const current = segments.at(-1);
    const gap = previous ? item.x - (previous.x + previous.width) : Number.POSITIVE_INFINITY;
    if (!current || !previous || gap > SEGMENT_GAP * item.fontSize) {
      segments.push({
        text: item.text.trim(),
        x: item.x,
        right: item.x + item.width,
        fontSize: item.fontSize,
      });
    } else {
      const needsSpace = gap > WORD_GAP * item.fontSize && !/\s$/.test(current.text);
      current.text = `${current.text}${needsSpace ? " " : ""}${item.text.trim()}`;
      current.right = Math.max(current.right, item.x + item.width);
      current.fontSize = Math.max(current.fontSize, item.fontSize);
    }
    previous = item;
  }
  return segments;
}

function toTextLine(pageNumber: number, items: PositionedTextItem[]): TextLine {
  const itemsLeftToRight = [...items].sort((left, right) => left.x - right.x);
  const segments = joinItemsIntoSegments(itemsLeftToRight);
  return {
    pageNumber,
    text: segments.map((segment) => segment.text).join(" "),
    x: Math.min(...items.map((item) => item.x)),
    right: Math.max(...items.map((item) => item.x + item.width)),
    top: Math.min(...items.map((item) => item.top)),
    bottom: Math.max(...items.map((item) => item.top + item.height)),
    fontSize: Math.max(...items.map((item) => item.fontSize)),
    segments,
  };
}

/** Rebuilds reading-order lines from loose text items, top to bottom then left to right. */
export function groupTextItemsIntoLines(page: PdfPageText): TextLine[] {
  const itemsTopToBottom = [...page.items].sort(
    (left, right) => left.top - right.top || left.x - right.x,
  );
  const itemGroups: PositionedTextItem[][] = [];
  for (const item of itemsTopToBottom) {
    const group = itemGroups.at(-1);
    const anchor = group?.[0];
    const isSameLine =
      anchor !== undefined &&
      Math.abs(verticalCentre(anchor) - verticalCentre(item)) <=
        SAME_LINE_TOLERANCE * Math.min(anchor.fontSize, item.fontSize);
    if (group && isSameLine) group.push(item);
    else itemGroups.push([item]);
  }
  return itemGroups.map((items) => toTextLine(page.pageNumber, items));
}
