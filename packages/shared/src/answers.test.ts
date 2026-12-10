import { describe, expect, it } from "vitest";
import { MAX_QUESTION_LENGTH } from "./limits.js";
import { answerStreamEventSchema, askQuestionRequestSchema } from "./answers.js";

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

describe("answerStreamEventSchema", () => {
  it("accepts a not_found result with closest passages", () => {
    const event = {
      type: "result",
      messageId: SAMPLE_UUID,
      answer: {
        state: "not_found",
        summary: "Your documents don't cover this.",
        claims: [],
        missingAspects: null,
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
          passagesKept: 0,
          quotesVerified: 0,
          quotesRejected: 0,
        },
      },
    };
    expect(answerStreamEventSchema.safeParse(event).success).toBe(true);
  });

  it("rejects an error event with an unknown code", () => {
    const event = { type: "error", code: "SOMETHING_ELSE", message: "x" };
    expect(answerStreamEventSchema.safeParse(event).success).toBe(false);
  });
});
