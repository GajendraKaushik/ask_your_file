import { describe, expect, it } from "vitest";
import { applyStreamEvent, EMPTY_ANSWER_DRAFT } from "./apply-stream-event";

describe("applyStreamEvent", () => {
  it("records the stage and reply text", () => {
    const withStage = applyStreamEvent(EMPTY_ANSWER_DRAFT, { type: "stage", stage: "reading" });
    const withReply = applyStreamEvent(withStage, {
      type: "reply",
      messageId: "11111111-1111-4111-8111-111111111111",
      text: "Hi there",
    });
    expect(withReply).toMatchObject({ stage: "reading", replyText: "Hi there" });
  });

  it("keeps text that already arrived when an error follows", () => {
    const withReply = applyStreamEvent(EMPTY_ANSWER_DRAFT, {
      type: "reply",
      messageId: "11111111-1111-4111-8111-111111111111",
      text: "Partly written",
    });
    const failed = applyStreamEvent(withReply, {
      type: "error",
      code: "AI_BUSY",
      message: "Busy",
      requestId: "req-1",
    });
    expect(failed).toMatchObject({ replyText: "Partly written", errorMessage: "Busy" });
  });

  it("does not change the draft it was given", () => {
    applyStreamEvent(EMPTY_ANSWER_DRAFT, { type: "stage", stage: "searching" });
    expect(EMPTY_ANSWER_DRAFT.stage).toBeNull();
  });
});
