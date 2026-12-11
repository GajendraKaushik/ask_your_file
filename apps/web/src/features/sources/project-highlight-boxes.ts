import type { CSSProperties } from "react";
import type { HighlightBox } from "@cwyd/shared";

/** Boxes are stored as shares of the page, so percentages place them exactly at any zoom or width. */
export function toHighlightStyle(box: HighlightBox): CSSProperties {
  return {
    left: `${box.x * 100}%`,
    top: `${box.y * 100}%`,
    width: `${box.width * 100}%`,
    height: `${box.height * 100}%`,
  };
}

/** The pages other than the one shown that also hold part of the quote, in reading order. */
export function pagesWithOtherBoxes(boxes: HighlightBox[], shownPage: number): number[] {
  const pages = new Set(boxes.map((box) => box.pageNumber).filter((page) => page !== shownPage));
  return [...pages].sort((first, second) => first - second);
}
