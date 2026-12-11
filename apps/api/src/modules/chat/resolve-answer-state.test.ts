import { describe, expect, it } from "vitest";
import type { VerifiedClaim } from "@cwyd/shared";
import { resolveAnswerState } from "./resolve-answer-state.js";

function claim(documentId: string): VerifiedClaim {
  return {
    text: "claim",
    quote: "quote",
    chunkId: "c1000000-0000-4000-8000-000000000001",
    documentId,
    documentTitle: "Doc",
    versionNumber: 1,
    pageNumber: 1,
    highlightBoxes: [],
  };
}

const DOC_A = "a1000000-0000-4000-8000-000000000001";
const DOC_B = "b1000000-0000-4000-8000-000000000002";

describe("resolveAnswerState", () => {
  it("is not_found when no claim survived verification", () => {
    expect(
      resolveAnswerState({ claims: [], modelSaysConflicting: true, missingAspects: null }),
    ).toBe("not_found");
  });

  it("is answered for verified claims from one document", () => {
    expect(
      resolveAnswerState({
        claims: [claim(DOC_A)],
        modelSaysConflicting: false,
        missingAspects: null,
      }),
    ).toBe("answered");
  });

  it("is conflicting only when the sources come from two documents", () => {
    expect(
      resolveAnswerState({
        claims: [claim(DOC_A), claim(DOC_B)],
        modelSaysConflicting: true,
        missingAspects: null,
      }),
    ).toBe("conflicting");
    expect(
      resolveAnswerState({
        claims: [claim(DOC_A), claim(DOC_A)],
        modelSaysConflicting: true,
        missingAspects: null,
      }),
    ).toBe("answered");
  });

  it("is partial when the model names what is missing", () => {
    expect(
      resolveAnswerState({
        claims: [claim(DOC_A)],
        modelSaysConflicting: false,
        missingAspects: "the price",
      }),
    ).toBe("partial");
  });
});
