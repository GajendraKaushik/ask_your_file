import { describe, expect, it } from "vitest";
import { classifyMessageIntent } from "./classify-message-intent.js";

describe("classifyMessageIntent", () => {
  it.each(["hi", "Hello!", "thank you", "good morning"])("treats %s as a greeting", (text) => {
    expect(classifyMessageIntent(text)).toBe("greeting");
  });

  it.each(["what can you do?", "how does this work"])("treats %s as a help request", (text) => {
    expect(classifyMessageIntent(text)).toBe("help");
  });

  it("does not treat a question that starts with a help phrase as a help request", () => {
    expect(classifyMessageIntent("What can you do if the supplier is late?")).toBe(
      "document_question",
    );
    expect(classifyMessageIntent("How do I use the voucher code expiry rule?")).toBe(
      "document_question",
    );
  });

  it("treats anything else as a document question", () => {
    expect(classifyMessageIntent("What is the refund window?")).toBe("document_question");
    expect(classifyMessageIntent("hi, what is the refund window?")).toBe("document_question");
  });
});
