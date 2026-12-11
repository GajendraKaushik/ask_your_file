import { describe, expect, it, vi } from "vitest";
import { createEmbeddingModel, type EmbeddingExtractor } from "./embedding-model.js";
import { ModelUnavailableError } from "./model-unavailable-error.js";

function fakeExtractor(): EmbeddingExtractor {
  return async (texts) => ({ tolist: () => texts.map(() => [3, 4]) });
}

describe("createEmbeddingModel", () => {
  it("returns unit-length vectors", async () => {
    const embed = createEmbeddingModel(async () => fakeExtractor());
    await expect(embed(["one"])).resolves.toEqual([[0.6, 0.8]]);
  });

  it("loads the model once and reuses it", async () => {
    const load = vi.fn(async () => fakeExtractor());
    const embed = createEmbeddingModel(load);
    await embed(["one"]);
    await embed(["two"]);
    expect(load).toHaveBeenCalledTimes(1);
  });

  it("reports a failed load and tries again on the next call", async () => {
    const load = vi
      .fn<() => Promise<EmbeddingExtractor>>()
      .mockRejectedValueOnce(new Error("download reset"))
      .mockResolvedValueOnce(fakeExtractor());
    const embed = createEmbeddingModel(load);
    await expect(embed(["one"])).rejects.toBeInstanceOf(ModelUnavailableError);
    await expect(embed(["one"])).resolves.toHaveLength(1);
    expect(load).toHaveBeenCalledTimes(2);
  });
});
