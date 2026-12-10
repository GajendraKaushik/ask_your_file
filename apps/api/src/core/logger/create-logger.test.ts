import { Writable } from "node:stream";
import { describe, expect, it } from "vitest";
import { createLogger } from "./create-logger.js";

function createCapturingStream(): { stream: Writable; lines: string[] } {
  const lines: string[] = [];
  const stream = new Writable({
    write(chunk, _encoding, done) {
      lines.push(String(chunk));
      done();
    },
  });
  return { stream, lines };
}

describe("createLogger", () => {
  it("removes tokens, questions and document content from log lines", () => {
    const { stream, lines } = createCapturingStream();
    const logger = createLogger("info", stream);

    logger.info(
      {
        req: { headers: { authorization: "Bearer secret-token", cookie: "sb=secret" } },
        payload: { question: "what is my salary?", content: "confidential paragraph" },
        documentId: "doc-123",
      },
      "handled",
    );

    logger.info({ question: "top-level question", chunk: { meta: { text: "nested text" } } }, "x");

    const logLine = lines.join("");
    expect(logLine).toContain("doc-123");
    expect(logLine).not.toContain("secret-token");
    expect(logLine).not.toContain("sb=secret");
    expect(logLine).not.toContain("what is my salary?");
    expect(logLine).not.toContain("confidential paragraph");
    expect(logLine).not.toContain("top-level question");
    expect(logLine).not.toContain("nested text");
  });
});
