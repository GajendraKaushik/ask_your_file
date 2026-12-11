import { AppError } from "../../core/errors/app-error.js";
import type { TextEmbedder } from "../../core/models/embedding-model.js";
import { QUERY_INSTRUCTION } from "./retrieval-settings.js";

/** The query vector: the question with the retrieval instruction bge expects in front of it. */
export async function embedQuery(embedder: TextEmbedder, question: string): Promise<number[]> {
  const [vector] = await embedder([`${QUERY_INSTRUCTION}${question}`]);
  if (!vector)
    throw new AppError("INTERNAL_ERROR", {
      internalDetail: "embedder returned no vector for the query",
    });
  return vector;
}
