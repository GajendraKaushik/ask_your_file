import type { TextEmbedder } from "../../../../core/models/embedding-model.js";
import { ModelUnavailableError } from "../../../../core/models/model-unavailable-error.js";
import { IngestionError } from "../../ingestion-error.js";
import type { PassageEmbedder } from "./embed-passages.js";

/**
 * Reports a model that could not load as a transient ingestion failure, so the job is retried
 * rather than failed for good. Other errors pass through unchanged.
 */
export function toIngestionEmbedder(embedder: TextEmbedder): PassageEmbedder {
  return async (texts) => {
    try {
      return await embedder(texts);
    } catch (error) {
      if (error instanceof ModelUnavailableError) {
        throw new IngestionError("EMBEDDING_MODEL_UNAVAILABLE", false, { cause: error });
      }
      throw error;
    }
  };
}
