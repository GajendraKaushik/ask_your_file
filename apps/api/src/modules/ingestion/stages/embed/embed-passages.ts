import { normalizeVector } from "../../../../core/models/normalize-vector.js";
import type { TextEmbedder } from "../../../../core/models/embedding-model.js";

/** Turns each text into a vector, in the order given. */
export type PassageEmbedder = TextEmbedder;

/**
 * Passages per model call. Measured on this machine: peak memory was about 292 MB at 4 passages,
 * 336 MB at 8 and 469 MB at 32, and the free host stops the process at 512 MB.
 */
export const EMBEDDING_BATCH_SIZE = 4;

/**
 * Embeds passages in batches and returns unit-length vectors aligned with the input order.
 * `afterEachBatch` runs once a batch is done, so a long document keeps its job lock fresh.
 */
export async function embedPassages(
  texts: string[],
  embedder: PassageEmbedder,
  afterEachBatch: () => Promise<void>,
): Promise<number[][]> {
  const vectors: number[][] = [];
  for (let start = 0; start < texts.length; start += EMBEDDING_BATCH_SIZE) {
    const batch = texts.slice(start, start + EMBEDDING_BATCH_SIZE);
    const batchVectors = await embedder(batch);
    if (batchVectors.length !== batch.length) {
      throw new Error(
        `embedder returned ${batchVectors.length} vectors for ${batch.length} passages`,
      );
    }
    vectors.push(...batchVectors.map(normalizeVector));
    await afterEachBatch();
  }
  return vectors;
}
