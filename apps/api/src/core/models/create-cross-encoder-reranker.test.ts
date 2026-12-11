import { describe, expect, it, vi } from "vitest";
import { createCrossEncoderReranker, type RerankingModel } from "./reranking-model.js";

function fakeModel(scores: number[]): RerankingModel {
  return {
    tokenize: (queries, passages) => ({ queries, passages }),
    classify: async () => ({ logits: { data: scores } }),
  };
}

describe("createCrossEncoderReranker", () => {
  it("returns one score per passage, in order", async () => {
    const rerank = createCrossEncoderReranker(async () => fakeModel([2.5, -1]));
    await expect(rerank("refund window", ["a", "b"])).resolves.toEqual([2.5, -1]);
  });

  it("loads the model only when there is something to score", async () => {
    const load = vi.fn(async () => fakeModel([]));
    const rerank = createCrossEncoderReranker(load);
    await expect(rerank("q", [])).resolves.toEqual([]);
    expect(load).not.toHaveBeenCalled();
  });
});

describe("createCrossEncoderReranker score count", () => {
  it("fails rather than silently dropping or inventing scores", async () => {
    const rerank = createCrossEncoderReranker(async () => fakeModel([5]));
    await expect(rerank("q", ["a", "b"])).rejects.toMatchObject({ code: "INTERNAL_ERROR" });
  });
});
