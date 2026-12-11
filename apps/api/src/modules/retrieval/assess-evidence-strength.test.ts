import { describe, expect, it } from "vitest";
import { assessEvidenceStrength } from "./assess-evidence-strength.js";

describe("assessEvidenceStrength", () => {
  it.each([
    [5, "sufficient"],
    [0, "sufficient"],
    [-2, "weak"],
    [-4, "weak"],
    [-5, "none"],
    [null, "none"],
  ] as const)("grades a top score of %s as %s", (score, strength) => {
    expect(assessEvidenceStrength(score)).toBe(strength);
  });
});
