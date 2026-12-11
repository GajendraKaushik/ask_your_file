import { describe, expect, it } from "vitest";
import { ANSWER_STATES } from "@cwyd/shared";
import { describeAnswerState } from "./describe-answer-state";

describe("describeAnswerState", () => {
  it("gives every answer state a title and an explanation", () => {
    for (const state of ANSWER_STATES) {
      const copy = describeAnswerState(state);
      expect(copy.title.length).toBeGreaterThan(0);
      expect(copy.body.length).toBeGreaterThan(0);
    }
  });

  it("never presents a not-found answer as a success", () => {
    expect(describeAnswerState("not_found").tone).not.toBe("success");
  });
});
