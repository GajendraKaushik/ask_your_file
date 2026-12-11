import { createLazyModel } from "./lazy-model.js";
import { ModelUnavailableError } from "./model-unavailable-error.js";
import { normalizeVector } from "./normalize-vector.js";

/** Turns each text into a unit-length vector, in the order given. */
export type TextEmbedder = (texts: string[]) => Promise<number[][]>;

export interface EmbeddingExtractor {
  (texts: string[], options: typeof MEAN_POOLING): Promise<{ tolist: () => number[][] }>;
}

/** Mean pooling is what the bge models were trained with. */
const MEAN_POOLING = { pooling: "mean" } as const;
/** The quantised bge-small model: 384 dimensions, small enough for a free-tier server. */
const EMBEDDING_MODEL_ID = "Xenova/bge-small-en-v1.5";
const EMBEDDING_MODEL_DTYPE = "q8";

/** Imported on first use, so loading the API does not load the model runtime. */
async function loadEmbeddingExtractor(): Promise<EmbeddingExtractor> {
  const { pipeline } = await import("@huggingface/transformers");
  const extractor = await pipeline("feature-extraction", EMBEDDING_MODEL_ID, {
    dtype: EMBEDDING_MODEL_DTYPE,
  });
  return (texts, options) => extractor(texts, options);
}

/** A text embedder whose model loads on the first call and is shared by every later call. */
export function createEmbeddingModel(
  loadExtractor: () => Promise<EmbeddingExtractor> = loadEmbeddingExtractor,
): TextEmbedder {
  const getExtractor = createLazyModel(loadExtractor, (error) => new ModelUnavailableError(error));
  return async (texts) => {
    const extractor = await getExtractor();
    return (await extractor(texts, MEAN_POOLING)).tolist().map(normalizeVector);
  };
}
