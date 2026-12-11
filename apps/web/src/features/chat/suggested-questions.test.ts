import { describe, expect, it } from "vitest";
import type { DocumentSummary } from "@cwyd/shared";
import { collectSuggestedQuestions } from "./suggested-questions";

function documentWithQuestions(questions: string[]): DocumentSummary {
  const version = {
    id: "11111111-1111-4111-8111-111111111111",
    versionNumber: 1,
    status: "ready" as const,
    failureCode: null,
    progressPercent: 100,
    mimeType: "application/pdf" as const,
    pageCount: 1,
    trustReport: {
      hiddenTextCount: 0,
      hiddenTextPages: [],
      instructionLikeCount: 0,
      instructionLikePages: [],
      invisibleCharacterCount: 0,
      scannedPages: [],
      summary: null,
      suggestedQuestions: questions,
    },
    changeSummary: null,
    createdAt: "2026-12-11T10:00:00.000Z",
  };
  return {
    id: "22222222-2222-4222-8222-222222222222",
    title: "Policy",
    createdAt: "2026-12-11T10:00:00.000Z",
    activeVersion: version,
    latestVersion: version,
    likelyPreviousDocument: null,
    replacedDocument: null,
  };
}

describe("collectSuggestedQuestions", () => {
  it("removes repeats regardless of case and surrounding spaces", () => {
    const suggestions = collectSuggestedQuestions([
      documentWithQuestions(["What is the refund window?", " what is the REFUND window? "]),
    ]);
    expect(suggestions).toEqual(["What is the refund window?"]);
  });

  it("caps the list so the empty state stays short", () => {
    const suggestions = collectSuggestedQuestions([
      documentWithQuestions(["a?", "b?", "c?", "d?", "e?", "f?"]),
    ]);
    expect(suggestions).toHaveLength(4);
  });

  it("returns nothing when no document has a scan", () => {
    expect(collectSuggestedQuestions([])).toEqual([]);
  });
});
