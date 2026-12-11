import { describe, expect, it } from "vitest";
import { classifyMessageIntent } from "./classify-message-intent.js";

describe("classifyMessageIntent", () => {
  it.each(["hi", "Hello!", "thank you", "good morning"])("treats %s as a greeting", (text) => {
    expect(classifyMessageIntent(text)).toBe("greeting");
  });

  it.each(["what can you do?", "how does this work"])("treats %s as a help request", (text) => {
    expect(classifyMessageIntent(text)).toBe("help");
  });

  it("treats anything else as a document question", () => {
    expect(classifyMessageIntent("What is the refund window?")).toBe("document_question");
    expect(classifyMessageIntent("hi, what is the refund window?")).toBe("document_question");
  });
});
