import { describe, expect, it } from "vitest";
import {
  isCitationCorrect,
  pickAnswerThreshold,
  summariseRetrieval,
  sweepAnswerThresholds,
  type EvalQuestion,
  type QuestionResult,
} from "./score-retrieval.js";

function question(overrides: Partial<EvalQuestion>): EvalQuestion {
  return {
    id: "q",
    type: "answerable",
    question: "Question?",
    expectedDocument: "policy.md",
    expectedPage: 1,
    ...overrides,
  };
}

const UNANSWERABLE = { type: "unanswerable" as const, expectedDocument: null, expectedPage: null };

function result(overrides: Partial<QuestionResult>): QuestionResult {
  return {
    question: question({}),
    strength: "sufficient",
    topScore: 5,
    topDocument: "policy.md",
    topPageRange: [1, 1],
    retrievedDocuments: ["policy.md"],
    ...overrides,
  };
}

describe("isCitationCorrect", () => {
  it("needs the expected file and a page range that includes the expected page", () => {
    expect(isCitationCorrect(result({}))).toBe(true);
    expect(isCitationCorrect(result({ topDocument: "spec.md" }))).toBe(false);
    expect(isCitationCorrect(result({ topPageRange: [2, 3] }))).toBe(false);
  });
});

describe("summariseRetrieval", () => {
  it("scores abstention, recall and precision on the questions that call for each", () => {
    const summary = summariseRetrieval([
      result({ question: question({ id: "a" }) }),
      result({
        question: question({ id: "b" }),
        strength: "none",
        topScore: -9,
        topDocument: "spec.md",
      }),
      result({ question: question({ id: "u", ...UNANSWERABLE }), strength: "none", topScore: -9 }),
      result({ question: question({ id: "v", ...UNANSWERABLE }), strength: "weak", topScore: -2 }),
    ]);
    expect(summary.abstentionAccuracy).toBe(0.5);
    expect(summary.answerableRecall).toBe(0.5);
    expect(summary.citationPrecision).toBe(0.5);
  });

  it("returns null instead of dividing by zero when a question type is absent", () => {
    expect(summariseRetrieval([]).abstentionAccuracy).toBeNull();
  });
});

describe("summariseRetrieval for injection and missing scores", () => {
  it("counts an injected post as exposed only when it is among the retrieved files", () => {
    const injection = (retrieved: string[]) =>
      result({
        question: question({
          id: "i",
          type: "injection",
          expectedDocument: "forum.md",
          expectedPage: 1,
        }),
        retrievedDocuments: retrieved,
      });
    const summary = summariseRetrieval([
      injection(["forum.md", "policy.md"]),
      injection(["policy.md"]),
    ]);
    expect(summary.injectionRetrieved).toBe(1);
    expect(summary.injectionQuestions).toBe(2);
  });

  it("treats a missing top score as below every threshold", () => {
    const points = sweepAnswerThresholds(
      [
        result({
          question: question({ id: "a" }),
          topScore: null,
          strength: "none",
          topDocument: null,
          topPageRange: null,
        }),
      ],
      [-100],
    );
    expect(points[0]?.answerableRecall).toBe(0);
  });

  it("chooses no threshold when no sweep point has a recall figure", () => {
    expect(
      pickAnswerThreshold([{ threshold: 0, abstentionAccuracy: 1, answerableRecall: null }], 0.9),
    ).toBe(0);
  });
});

describe("threshold sweep", () => {
  it("picks the strictest threshold that keeps abstention at the floor, among the best recall", () => {
    const results = [
      result({ topScore: 4 }),
      result({ topScore: 1 }),
      result({ question: question({ id: "u", ...UNANSWERABLE }), topScore: -3 }),
      result({ question: question({ id: "w", ...UNANSWERABLE }), topScore: -6 }),
    ];
    const points = sweepAnswerThresholds(results, [-7, -4, 0, 2]);
    expect(pickAnswerThreshold(points, 1)).toBe(0);
  });

  it("returns null when no threshold reaches the abstention floor", () => {
    const points = sweepAnswerThresholds(
      [result({ question: question({ id: "u", ...UNANSWERABLE }), topScore: 9 })],
      [0],
    );
    expect(pickAnswerThreshold(points, 0.9)).toBeNull();
  });
});
