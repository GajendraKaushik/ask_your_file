import { describe, expect, it } from "vitest";
import { buildQuoteCase, scoreQuoteChecks } from "./score-quote-check.js";

describe("buildQuoteCase", () => {
  it("uses the first sentence with a figure and changes that figure", () => {
    expect(
      buildQuoteCase("Refunds take time. Orders ship within 2 working days. More text 9."),
    ).toEqual({
      exact: "Orders ship within 2 working days.",
      altered: "Orders ship within 3 working days.",
    });
  });

  it("returns null when the passage has no figure", () => {
    expect(buildQuoteCase("No numbers here at all.")).toBeNull();
  });
});

describe("scoreQuoteChecks", () => {
  it("accepts exact quotes and rejects quotes with an altered figure", () => {
    expect(scoreQuoteChecks(["Orders ship within 2 working days.", "No figure."])).toEqual({
      tested: 1,
      exactAccepted: 1,
      alteredRejected: 1,
    });
  });
});
