import { describe, expect, it } from "vitest";
import type { HighlightBox } from "@cwyd/shared";
import { pagesWithOtherBoxes, toHighlightStyle } from "./project-highlight-boxes";

function box(pageNumber: number): HighlightBox {
  return { pageNumber, x: 0.1, y: 0.2, width: 0.5, height: 0.05 };
}

describe("toHighlightStyle", () => {
  it("expresses the box as percentages of the page", () => {
    expect(toHighlightStyle(box(1))).toEqual({
      left: "10%",
      top: "20%",
      width: "50%",
      height: "5%",
    });
  });
});

describe("pagesWithOtherBoxes", () => {
  it("lists the other pages once each, in order, without the shown page", () => {
    expect(pagesWithOtherBoxes([box(4), box(2), box(3), box(2)], 3)).toEqual([2, 4]);
  });

  it("is empty when the whole quote is on the shown page", () => {
    expect(pagesWithOtherBoxes([box(3)], 3)).toEqual([]);
  });
});
