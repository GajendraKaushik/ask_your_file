import { describe, expect, it } from "vitest";
import { computeMinHashSignature, estimateMinHashSimilarity } from "./minhash.js";

const POLICY =
  "Refunds are paid within thirty days of the return request. Shipping fees are not refunded. " +
  "Refunds go back to the original payment method and never take longer than two weeks.";

describe("computeMinHashSignature", () => {
  it("gives identical texts identical sketches", () => {
    expect(
      estimateMinHashSimilarity(computeMinHashSignature(POLICY), computeMinHashSignature(POLICY)),
    ).toBe(1);
  });

  it("ignores case, punctuation and spacing", () => {
    const reformatted = POLICY.toUpperCase().replace(/[.,]/g, "").replace(/ /g, "   ");
    expect(
      estimateMinHashSimilarity(
        computeMinHashSignature(POLICY),
        computeMinHashSignature(reformatted),
      ),
    ).toBe(1);
  });

  it("scores unrelated texts far below the version threshold", () => {
    const unrelated =
      "Photosynthesis converts sunlight into chemical energy inside plant cells every day.";
    const similarity = estimateMinHashSimilarity(
      computeMinHashSignature(POLICY),
      computeMinHashSignature(unrelated),
    );
    expect(similarity).toBeLessThan(0.2);
  });

  it("scores a lightly edited text well above unrelated text", () => {
    const edited = POLICY.replace("thirty days", "forty five days");
    const similarity = estimateMinHashSimilarity(
      computeMinHashSignature(POLICY),
      computeMinHashSignature(edited),
    );
    expect(similarity).toBeGreaterThan(0.6);
  });

  it("has no sketch for empty text, and never scores it as a match", () => {
    expect(computeMinHashSignature("   ")).toEqual([]);
    expect(estimateMinHashSimilarity([], [])).toBe(0);
  });
});
