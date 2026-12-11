import { describe, expect, it } from "vitest";
import { describeQuota } from "./describe-quota";

describe("describeQuota", () => {
  it("shows today's question and upload counts against their limits", () => {
    expect(
      describeQuota({
        questionsUsed: 3,
        questionsLimit: 50,
        uploadsUsed: 1,
        uploadsLimit: 10,
        resetsAt: "2026-12-12T00:00:00.000Z",
      }),
    ).toBe("Questions today 3 of 50 · Uploads 1 of 10");
  });
});
