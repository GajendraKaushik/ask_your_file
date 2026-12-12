import { describe, expect, it, vi } from "vitest";
import { EMBEDDING_BATCH_SIZE, embedPassages } from "./embed-passages.js";

const texts = (count: number) => Array.from({ length: count }, (_, index) => `passage ${index}`);

describe("embedPassages", () => {
  it("embeds passages in batches of the configured size", async () => {
    const embedder = vi.fn(async (batch: string[]) => batch.map(() => [1, 0]));
    const afterEachBatch = vi.fn(async () => undefined);
    const passageCount = EMBEDDING_BATCH_SIZE * 2 + 1;
    await embedPassages(texts(passageCount), embedder, afterEachBatch);
    expect(embedder.mock.calls.map(([batch]) => batch.length)).toEqual([
      EMBEDDING_BATCH_SIZE,
      EMBEDDING_BATCH_SIZE,
      1,
    ]);
    expect(afterEachBatch).toHaveBeenCalledTimes(3);
  });

  it("returns unit-length vectors in the order the passages were given", async () => {
    const embedder = async (batch: string[]) =>
      batch.map((_, index) => [3 * (index + 1), 4 * (index + 1)]);
    const vectors = await embedPassages(["a", "b"], embedder, async () => undefined);
    expect(vectors[0]).toEqual([0.6, 0.8]);
    expect(vectors[1]).toEqual([0.6, 0.8]);
  });

  it("fails rather than pairing passages with the wrong vectors", async () => {
    const embedder = async () => [[1, 0]];
    await expect(embedPassages(["a", "b"], embedder, async () => undefined)).rejects.toThrow(
      /1 vectors for 2 passages/,
    );
  });
});
