import { describe, expect, it } from "vitest";
import { isSearchableQuery } from "./searchable-query.js";

describe("isSearchableQuery", () => {
  it.each(["What is the refund window?", "clause 14.2(b)", "Invoice 2025"])(
    "accepts %s",
    (question) => {
      expect(isSearchableQuery(question)).toBe(true);
    },
  );

  it.each([
    "the and of?",
    "??? !!!",
    "   ",
    "is it a",
    "can you do it",
    "does it not",
    "there is nothing",
  ])("rejects a question with no real words: %s", (question) => {
    expect(isSearchableQuery(question)).toBe(false);
  });
});
