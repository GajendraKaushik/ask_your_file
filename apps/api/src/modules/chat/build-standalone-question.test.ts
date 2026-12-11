import { describe, expect, it } from "vitest";
import { buildStandaloneQuestion } from "./build-standalone-question.js";

describe("buildStandaloneQuestion", () => {
  it("returns the question unchanged when there is no earlier question", () => {
    expect(buildStandaloneQuestion("and for refunds?", undefined)).toBe("and for refunds?");
  });

  it("merges a short follow-up with the question before it", () => {
    expect(buildStandaloneQuestion("and for refunds?", "What is the warranty period?")).toBe(
      "What is the warranty period? and for refunds?",
    );
  });

  it("leaves a long question standing alone", () => {
    const longQuestion =
      "Please list every obligation the supplier has under the contract in detail";
    expect(buildStandaloneQuestion(longQuestion, "What is the warranty period?")).toBe(
      longQuestion,
    );
  });
});
