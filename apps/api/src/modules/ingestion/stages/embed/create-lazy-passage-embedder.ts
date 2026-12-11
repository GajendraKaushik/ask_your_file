import { IngestionError } from "../../ingestion-error.js";
import type { PassageEmbedder } from "./embed-passages.js";

/** Mean pooling is what the bge models were trained with; the output is normalised separately. */
const MEAN_POOLING = { pooling: "mean" } as const;

export interface PassageExtractor {
  (texts: string[], options: typeof MEAN_POOLING): Promise<{ tolist: () => number[][] }>;
}

/**
 * Loads the model on the first batch, not at boot, so the API starts quickly. A failed load is
 * forgotten, so the next job tries again. The failure is transient: the worker retries the job.
 */
export function createLazyPassageEmbedder(
  loadExtractor: () => Promise<PassageExtractor>,
): PassageEmbedder {
  let extractorPromise: Promise<PassageExtractor> | null = null;

  return async (texts) => {
    extractorPromise ??= loadExtractor().catch((error: unknown) => {
      extractorPromise = null;
      throw new IngestionError("EMBEDDING_MODEL_UNAVAILABLE", false, {
        cause: error,
        internalDetail: error instanceof Error ? error.message : String(error),
      });
    });
    const extractor = await extractorPromise;
    return (await extractor(texts, MEAN_POOLING)).tolist();
  };
}
