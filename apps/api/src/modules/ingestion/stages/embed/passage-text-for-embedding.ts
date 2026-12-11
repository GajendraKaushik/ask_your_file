import type { DocumentChunk } from "../chunk/document-chunk.js";

/**
 * The text a chunk is embedded from. Its heading path goes first, so a passage such as
 * "Refunds > Exceptions" is matched by the topic it sits under, not only by its own words.
 */
export function passageTextForEmbedding(chunk: DocumentChunk): string {
  return chunk.headingPath ? `${chunk.headingPath}\n${chunk.content}` : chunk.content;
}
