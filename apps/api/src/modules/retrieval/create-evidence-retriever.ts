import type { SupabaseClient } from "@supabase/supabase-js";
import { AppError } from "../../core/errors/app-error.js";
import { ModelUnavailableError } from "../../core/models/model-unavailable-error.js";
import type { PassageReranker } from "../../core/models/reranking-model.js";
import type { TextEmbedder } from "../../core/models/embedding-model.js";
import { embedQuery } from "./embed-query.js";
import { fetchChunksById } from "./fetch-parent-chunks.repository.js";
import { hasReadyDocuments } from "./ready-documents.repository.js";
import { retrieveEvidence, type EvidenceResult } from "./retrieve-evidence.js";
import { searchChunksHybrid } from "./search-chunks.repository.js";

interface RetrievalModels {
  embedder: TextEmbedder;
  reranker: PassageReranker;
}

/**
 * Binds the models, loaded once per process, to a database client. The client is the signed-in
 * user's, so every table the retrieval reads is filtered by the user's own rows.
 */
export function createEvidenceRetriever(
  models: RetrievalModels,
): (
  db: SupabaseClient,
  question: string,
  options?: { documentIds?: string[] | null },
) => Promise<EvidenceResult> {
  return async (db, question, options) => {
    try {
      return await retrieveEvidence(
        question,
        {
          hasReadyDocuments: () => hasReadyDocuments(db),
          embedQuery: (text) => embedQuery(models.embedder, text),
          searchChunks: (args) => searchChunksHybrid(db, args),
          fetchChunks: (chunkIds) => fetchChunksById(db, chunkIds),
          rerank: models.reranker,
        },
        options,
      );
    } catch (error) {
      if (error instanceof ModelUnavailableError) {
        throw new AppError("EMBEDDING_MODEL_UNAVAILABLE", { cause: error });
      }
      throw error;
    }
  };
}
