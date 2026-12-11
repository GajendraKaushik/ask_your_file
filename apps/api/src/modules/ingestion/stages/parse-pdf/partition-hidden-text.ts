import { assignTextStyles } from "./assign-text-styles.js";
import { isHiddenTextItem } from "./detect-hidden-text-item.js";
import type { PositionedTextItem } from "./pdf-text-types.js";
import type { PageOperators } from "./read-page-operators.js";

interface PartitionedPageText {
  visibleItems: PositionedTextItem[];
  hiddenTexts: string[];
}

/** Splits a page's text runs into what the reader sees and what is hidden from them. */
export function partitionHiddenText(
  items: PositionedTextItem[],
  operators: PageOperators,
  box: { width: number; height: number },
): PartitionedPageText {
  const styles = assignTextStyles(items, operators.shownTexts);
  const layout = { ...box, hasDarkBackground: operators.hasDarkBackground };
  const visibleItems: PositionedTextItem[] = [];
  const hiddenTexts: string[] = [];
  items.forEach((item, index) => {
    if (isHiddenTextItem(item, styles[index] ?? null, layout)) hiddenTexts.push(item.text);
    else visibleItems.push(item);
  });
  return { visibleItems, hiddenTexts };
}
