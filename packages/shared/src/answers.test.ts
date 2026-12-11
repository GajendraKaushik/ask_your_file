import { describe, expect, it } from "vitest";
import { MAX_QUESTION_LENGTH } from "./limits.js";
import {
  answerResultSchema,
  answerStreamEventSchema,
  askQuestionRequestSchema,
  highlightBoxSchema,
} from "./answers.js";

const SAMPLE_UUID = "6f1c2d3e-4b5a-4c7d-8e9f-0a1b2c3d4e5f";

describe("askQuestionRequestSchema", () => {
  it("trims the question before validating it", () => {
    const parsed = askQuestionRequestSchema.parse({ question: "  What is the refund period?  " });
    expect(parsed.question).toBe("What is the refund period?");
  });

  it("rejects a question made only of whitespace", () => {
    expect(askQuestionRequestSchema.safeParse({ question: "   " }).success).toBe(false);
  });

  it("rejects a question longer than the limit", () => {
    const question = "a".repeat(MAX_QUESTION_LENGTH + 1);
    expect(askQuestionRequestSchema.safeParse({ question }).success).toBe(false);
  });
});

const SAMPLE_TRACE = {
  documentsSearched: 1,
  passagesFound: 4,
  passagesReranked: 4,
  passagesKept: 1,
  quotesVerified: 1,
  quotesRejected: 0,
};

const SAMPLE_CLAIM = {
  chunkId: SAMPLE_UUID,
  documentId: SAMPLE_UUID,
  documentTitle: "Leave policy.pdf",
  versionNumber: 2,
  pageNumber: 4,
  text: "Up to five days can be carried over.",
  quote: "Employees may carry over five days.",
  highlightBoxes: [],
};

describe("answerResultSchema", () => {
  it("rejects an answered result without any verified claim", () => {
    const answer = { state: "answered", summary: "Yes.", claims: [], trace: SAMPLE_TRACE };
    expect(answerResultSchema.safeParse(answer).success).toBe(false);
  });

  it("rejects a not_found result that carries claims", () => {
    const answer = {
      state: "not_found",
      summary: "Not covered.",
      claims: [SAMPLE_CLAIM],
      closestPassages: [],
      trace: SAMPLE_TRACE,
    };
    expect(answerResultSchema.safeParse(answer).success).toBe(false);
  });

  it("rejects a partial result that does not say what is missing", () => {
    const answer = {
      state: "partial",
      summary: "Partly.",
      claims: [SAMPLE_CLAIM],
      trace: SAMPLE_TRACE,
    };
    expect(answerResultSchema.safeParse(answer).success).toBe(false);
  });

  it("rejects a conflicting result with a single claim", () => {
    const answer = {
      state: "conflicting",
      summary: "Two views.",
      claims: [SAMPLE_CLAIM],
      trace: SAMPLE_TRACE,
    };
    expect(answerResultSchema.safeParse(answer).success).toBe(false);
  });

  it("rejects a claim whose quote is empty", () => {
    const answer = {
      state: "answered",
      summary: "Yes.",
      claims: [{ ...SAMPLE_CLAIM, quote: "  " }],
      trace: SAMPLE_TRACE,
    };
    expect(answerResultSchema.safeParse(answer).success).toBe(false);
  });

  it("accepts an answered result with a verified claim", () => {
    const answer = {
      state: "answered",
      summary: "Yes.",
      claims: [SAMPLE_CLAIM],
      trace: SAMPLE_TRACE,
    };
    expect(answerResultSchema.safeParse(answer).success).toBe(true);
  });
});

describe("highlightBoxSchema", () => {
  it("rejects coordinates outside the page", () => {
    const box = { pageNumber: 1, x: 0.2, y: 1.4, width: 0.3, height: 0.05 };
    expect(highlightBoxSchema.safeParse(box).success).toBe(false);
  });
});

describe("answerStreamEventSchema", () => {
  it("accepts a not_found result with closest passages", () => {
    const event = {
      type: "result",
      messageId: SAMPLE_UUID,
      answer: {
        state: "not_found",
        summary: "Your documents don't cover this.",
        claims: [],
        closestPassages: [
          {
            chunkId: SAMPLE_UUID,
            documentId: SAMPLE_UUID,
            documentTitle: "Leave policy.pdf",
            versionNumber: 2,
            pageNumber: 4,
            excerpt: "Employees may carry over five days.",
          },
        ],
        trace: {
          documentsSearched: 3,
          passagesFound: 12,
          passagesReranked: 12,
          passagesKept: 0,
          quotesVerified: 0,
          quotesRejected: 0,
        },
      },
    };
    expect(answerStreamEventSchema.safeParse(event).success).toBe(true);
  });

  it("rejects an error event with an unknown code", () => {
    const event = { type: "error", code: "SOMETHING_ELSE", message: "x", requestId: "req-1" };
    expect(answerStreamEventSchema.safeParse(event).success).toBe(false);
  });
});
