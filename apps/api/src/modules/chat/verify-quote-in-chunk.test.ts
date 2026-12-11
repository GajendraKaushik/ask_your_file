import { describe, expect, it } from "vitest";
import { verifyQuoteInChunk } from "./verify-quote-in-chunk.js";

const CHUNK =
  "Refunds are issued within 14 days of purchase. Clause 14.2(b) applies to digital goods.";

describe("verifyQuoteInChunk", () => {
  it("accepts an exact quote", () => {
    expect(verifyQuoteInChunk("Refunds are issued within 14 days of purchase.", CHUNK)).toBe(true);
  });

  it("ignores case, punctuation and spacing differences", () => {
    expect(verifyQuoteInChunk("refunds are issued within 14 days  of purchase", CHUNK)).toBe(true);
  });

  it("finds an exact clause identifier", () => {
    expect(verifyQuoteInChunk("Clause 14.2(b)", CHUNK)).toBe(true);
  });

  it("accepts a quote with one small wording slip", () => {
    expect(verifyQuoteInChunk("Refunds are issued within 14 days of the purchase.", CHUNK)).toBe(
      true,
    );
  });

  it("rejects a quote the chunk does not contain", () => {
    expect(verifyQuoteInChunk("Refunds are issued within 30 days of purchase.", CHUNK)).toBe(false);
    expect(
      verifyQuoteInChunk("The warranty lasts five years and covers accidental damage.", CHUNK),
    ).toBe(false);
  });

  it("rejects an empty or symbol-only quote", () => {
    expect(verifyQuoteInChunk("  ", CHUNK)).toBe(false);
    expect(verifyQuoteInChunk("...", CHUNK)).toBe(false);
  });

  it("does not match a figure inside a longer figure", () => {
    expect(verifyQuoteInChunk("within 30 days", "Returns within 130 days are accepted.")).toBe(
      false,
    );
  });

  it("does not match a figure that differs only by an attached suffix", () => {
    expect(verifyQuoteInChunk("the 30 day", "Claims close on the 30th day after delivery.")).toBe(
      false,
    );
  });

  it("checks the figures in the matched passage, not elsewhere in the chunk", () => {
    const chunk = "Refunds within 14 days are accepted. Exchanges within 30 days are accepted.";
    expect(verifyQuoteInChunk("Refunds within 30 days are accepted", chunk)).toBe(false);
  });

  it("rejects a fuzzy quote that drops a negation", () => {
    const chunk =
      "Customers may not return items after 14 days and refunds are not allowed for sale items.";
    expect(
      verifyQuoteInChunk(
        "Customers may return items after 14 days and refunds are allowed for sale items",
        chunk,
      ),
    ).toBe(false);
  });
});
