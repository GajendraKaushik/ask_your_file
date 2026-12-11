import { describe, expect, it } from "vitest";
import { assessEvidenceStrength } from "./assess-evidence-strength.js";
import { WEAK_EVIDENCE_SCORE } from "./retrieval-settings.js";

describe("assessEvidenceStrength", () => {
  it.each([
    [5, "sufficient"],
    [0, "sufficient"],
    [-2, "weak"],
    [-11, "weak"],
    [-13, "none"],
    [null, "none"],
  ] as const)("grades a top score of %s as %s", (score, strength) => {
    expect(assessEvidenceStrength(score)).toBe(strength);
  });

  it("never answers below the weak threshold, even when the sufficient threshold is lower", () => {
    expect(assessEvidenceStrength(WEAK_EVIDENCE_SCORE - 0.01)).toBe("none");
  });
});
