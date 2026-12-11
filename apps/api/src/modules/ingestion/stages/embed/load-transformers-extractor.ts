import type { PassageExtractor } from "./create-lazy-passage-embedder.js";

/** The quantised bge-small model: 384 dimensions, small enough for a free-tier server. */
const EMBEDDING_MODEL_ID = "Xenova/bge-small-en-v1.5";
const EMBEDDING_MODEL_DTYPE = "q8";

/** Imported on first use, so loading the API does not load the model runtime. */
export async function loadTransformersExtractor(): Promise<PassageExtractor> {
  const { pipeline } = await import("@huggingface/transformers");
  const extractor = await pipeline("feature-extraction", EMBEDDING_MODEL_ID, {
    dtype: EMBEDDING_MODEL_DTYPE,
  });
  return (texts, options) => extractor(texts, options);
}
