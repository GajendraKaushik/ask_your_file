import { describe, expect, it } from "vitest";
import type { SourceSpan } from "../ingestion/parsed-document.js";
import { mapQuoteToHighlightBoxes } from "./map-quote-to-highlight-boxes.js";

function span(overrides: Partial<SourceSpan>): SourceSpan {
  return {
    pageNumber: 1,
    x: 0.1,
    y: 0.2,
    width: 0.8,
    height: 0.05,
    charStart: 0,
    charEnd: 10,
    ...overrides,
  };
}

describe("mapQuoteToHighlightBoxes", () => {
  it("covers a quote that sits on one line", () => {
    const content = "Refunds are paid within 30 days.";
    const boxes = mapQuoteToHighlightBoxes("within 30 days", content, [
      span({ charStart: 0, charEnd: content.length }),
    ]);
    expect(boxes).toHaveLength(1);
    expect(boxes[0]?.pageNumber).toBe(1);
    expect(boxes[0]?.width).toBeGreaterThan(0);
    expect(boxes[0]?.width).toBeLessThan(0.8);
  });

  it("gives boxes on both pages when a quote spans a page break", () => {
    const content = "Fees are reviewed yearly. Late fees apply after 14 days.";
    const boxes = mapQuoteToHighlightBoxes("yearly. Late fees apply", content, [
      span({ pageNumber: 2, charStart: 0, charEnd: 28 }),
      span({ pageNumber: 3, charStart: 28, charEnd: content.length }),
    ]);
    expect(boxes.map((box) => box.pageNumber)).toEqual([2, 3]);
  });

  it("matches despite case and punctuation differences", () => {
    const content = "Clause 14.2(b): The fee is 5%.";
    const boxes = mapQuoteToHighlightBoxes("the fee is 5", content, [
      span({ charStart: 0, charEnd: content.length }),
    ]);
    expect(boxes).toHaveLength(1);
  });

  it("returns nothing when the quote is not an exact match", () => {
    const content = "Refunds are paid within 30 days.";
    expect(
      mapQuoteToHighlightBoxes("refunds within 90 days", content, [
        span({ charEnd: content.length }),
      ]),
    ).toEqual([]);
  });

  it("returns nothing for a span the quote does not touch", () => {
    const content = "First line. Second line.";
    const boxes = mapQuoteToHighlightBoxes("Second line", content, [
      span({ charStart: 0, charEnd: 11 }),
    ]);
    expect(boxes).toEqual([]);
  });
});
