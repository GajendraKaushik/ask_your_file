import type { FillColor } from "./read-page-operators.js";
import type { PositionedTextItem } from "./pdf-text-types.js";
import type { TextStyle } from "./read-page-operators.js";

/** Text smaller than this (in points) is a hiding device; real footnotes are larger. */
const MIN_VISIBLE_FONT_SIZE_POINTS = 2;
/** A fill this close to white is invisible on a white page. */
const MIN_BACKGROUND_CHANNEL = 240;

interface PageLayout {
  width: number;
  height: number;
  hasDarkBackground: boolean;
}

function isNearWhite(color: FillColor | null): boolean {
  if (!color) return false;
  return [color.red, color.green, color.blue].every((channel) => channel >= MIN_BACKGROUND_CHANNEL);
}

function isOutsidePage(item: PositionedTextItem, page: PageLayout): boolean {
  return (
    item.x + item.width <= 0 ||
    item.x >= page.width ||
    item.top + item.height <= 0 ||
    item.top >= page.height
  );
}

/**
 * True when a text run is hidden from the reader: too small to read, drawn entirely off the page,
 * drawn with the text render mode that makes it invisible, or drawn in a near-white fill on a
 * page with a light background. On a dark page light text is the visible text, so the colour
 * rule is not applied there.
 */
export function isHiddenTextItem(
  item: PositionedTextItem,
  style: TextStyle | null,
  page: PageLayout,
): boolean {
  return (
    item.fontSize < MIN_VISIBLE_FONT_SIZE_POINTS ||
    isOutsidePage(item, page) ||
    style?.isInvisible === true ||
    (!page.hasDarkBackground && isNearWhite(style?.fillColor ?? null))
  );
}
