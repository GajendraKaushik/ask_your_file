import { describe, expect, it } from "vitest";
import { parseModelAnswer } from "./parse-model-answer.js";

const CHUNK_ID = "c1000000-0000-4000-8000-000000000001";
const valid = {
  summary: "Refunds take 14 days.",
  conflicting: false,
  missingAspects: null,
  claims: [{ chunkId: CHUNK_ID, quote: "within 14 days", text: "Refunds take 14 days." }],
};

describe("parseModelAnswer", () => {
  it("parses a plain JSON reply", () => {
    expect(parseModelAnswer(JSON.stringify(valid)).claims).toHaveLength(1);
  });

  it("keeps the first six claims and cuts the rest instead of failing the whole reply", () => {
    const claims = Array.from({ length: 8 }, () => valid.claims[0]);
    expect(parseModelAnswer(JSON.stringify({ ...valid, claims })).claims).toHaveLength(6);
  });

  it("does not expose the model's free-text summary", () => {
    expect(parseModelAnswer(JSON.stringify(valid))).not.toHaveProperty("summary");
  });

  it("accepts a reply wrapped in a code fence", () => {
    expect(parseModelAnswer("```json\n" + JSON.stringify(valid) + "\n```").claims).toHaveLength(1);
  });

  it("throws on a reply that is not the expected shape, so the chain can repair it", () => {
    expect(() => parseModelAnswer("Sorry, I cannot help.")).toThrow();
    expect(() => parseModelAnswer(JSON.stringify({ summary: "x" }))).toThrow();
  });

  it("rejects a claim that does not name a chunk id", () => {
    const withoutChunk = { ...valid, claims: [{ quote: "q", text: "t" }] };
    expect(() => parseModelAnswer(JSON.stringify(withoutChunk))).toThrow();
  });
});
