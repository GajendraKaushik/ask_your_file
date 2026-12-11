import { describe, expect, it } from "vitest";
import type { SourceSpan } from "../ingestion/parsed-document.js";
import { mapQuoteToSource } from "./map-quote-to-source.js";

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

describe("mapQuoteToSource", () => {
  it("covers a quote that sits on one line", () => {
    const content = "Refunds are paid within 30 days.";
    const { pageNumber, highlightBoxes } = mapQuoteToSource("within 30 days", content, [
      span({ charEnd: content.length }),
    ]);
    expect(pageNumber).toBe(1);
    expect(highlightBoxes).toHaveLength(1);
    expect(highlightBoxes[0]?.width).toBeGreaterThan(0);
    expect(highlightBoxes[0]?.width).toBeLessThan(0.8);
  });

  it("gives boxes on both pages when a quote spans a page break", () => {
    const content = "Fees are reviewed yearly. Late fees apply after 14 days.";
    const { highlightBoxes } = mapQuoteToSource("yearly. Late fees apply", content, [
      span({ pageNumber: 2, charStart: 0, charEnd: 28 }),
      span({ pageNumber: 3, charStart: 28, charEnd: content.length }),
    ]);
    expect(highlightBoxes.map((box) => box.pageNumber)).toEqual([2, 3]);
  });

  it("draws every exact occurrence, not only the first", () => {
    const content = "Refunds in 30 days. Other: Refunds in 30 days.";
    const { highlightBoxes } = mapQuoteToSource("Refunds in 30 days", content, [
      span({ charEnd: content.length }),
    ]);
    expect(highlightBoxes).toHaveLength(2);
  });

  it("matches despite case and punctuation differences", () => {
    const content = "Clause 14.2(b): The fee is 5%.";
    const { highlightBoxes } = mapQuoteToSource("the fee is 5", content, [
      span({ charEnd: content.length }),
    ]);
    expect(highlightBoxes).toHaveLength(1);
  });

  it("locates a Greek quote whose final letter changes case-sensitively", () => {
    const content = "ΟΔΟΣ 5 ευρώ";
    const { highlightBoxes } = mapQuoteToSource("ΟΔΟΣ 5", content, [
      span({ charEnd: content.length }),
    ]);
    expect(highlightBoxes).toHaveLength(1);
  });

  it("names the page of the best-matching line for a fuzzy quote, without boxes", () => {
    const content = "Introduction text. Refunds are paid within thirty business days.";
    const result = mapQuoteToSource("refunds are paid within 30 business days", content, [
      span({ pageNumber: 4, charStart: 0, charEnd: 18 }),
      span({ pageNumber: 5, charStart: 18, charEnd: content.length }),
    ]);
    expect(result).toEqual({ pageNumber: 5, highlightBoxes: [] });
  });

  it("returns nothing for a span the quote does not touch", () => {
    const content = "First line. Second line.";
    const { highlightBoxes } = mapQuoteToSource("Second line", content, [
      span({ charStart: 0, charEnd: 11 }),
    ]);
    expect(highlightBoxes).toEqual([]);
  });
});
