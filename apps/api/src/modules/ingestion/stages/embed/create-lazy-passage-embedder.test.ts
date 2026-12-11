import { describe, expect, it, vi } from "vitest";
import { IngestionError } from "../../ingestion-error.js";
import {
  createLazyPassageEmbedder,
  type PassageExtractor,
} from "./create-lazy-passage-embedder.js";

function fakeExtractor(): PassageExtractor {
  return async (texts) => ({ tolist: () => texts.map(() => [0.5, 0.5]) });
}

describe("createLazyPassageEmbedder", () => {
  it("loads the model once and reuses it for later batches", async () => {
    const loadExtractor = vi.fn(async () => fakeExtractor());
    const embedder = createLazyPassageEmbedder(loadExtractor);
    await embedder(["one"]);
    await embedder(["two"]);
    expect(loadExtractor).toHaveBeenCalledTimes(1);
  });

  it("forgets a failed load so the next attempt loads the model again", async () => {
    const loadExtractor = vi
      .fn<() => Promise<PassageExtractor>>()
      .mockRejectedValueOnce(new Error("download reset"))
      .mockResolvedValueOnce(fakeExtractor());
    const embedder = createLazyPassageEmbedder(loadExtractor);

    const failure = await embedder(["one"]).catch((error: unknown) => error);
    expect(failure).toBeInstanceOf(IngestionError);
    expect((failure as IngestionError).code).toBe("EMBEDDING_MODEL_UNAVAILABLE");
    expect((failure as IngestionError).isPermanent).toBe(false);

    await expect(embedder(["one"])).resolves.toEqual([[0.5, 0.5]]);
    expect(loadExtractor).toHaveBeenCalledTimes(2);
  });
});
