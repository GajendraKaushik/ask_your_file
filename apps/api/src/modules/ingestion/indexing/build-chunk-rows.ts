import { randomUUID } from "node:crypto";
import type { DocumentChunk } from "../stages/chunk/document-chunk.js";

/** One chunk as the save function receives it. The database stamps the owner and version. */
export interface ChunkRow {
  id: string;
  parent_chunk_id: string | null;
  chunk_index: number;
  kind: DocumentChunk["kind"];
  content: string;
  heading_path: string;
  page_start: number;
  page_end: number;
  spans: DocumentChunk["spans"];
  embedding: string;
}

/** The bracketed text form is what pgvector reads, so floats are never sent as JSON numbers. */
function toVectorLiteral(vector: number[]): string {
  return `[${vector.join(",")}]`;
}

/**
 * Pairs every chunk with its embedding and gives it a database id. A table row points at its
 * table by id, so ids are assigned before any row is written.
 */
export function buildChunkRows(chunks: DocumentChunk[], vectors: number[][]): ChunkRow[] {
  const idByChunkIndex = new Map(chunks.map((chunk) => [chunk.chunkIndex, randomUUID()]));
  return chunks.map((chunk, position) => {
    const id = idByChunkIndex.get(chunk.chunkIndex);
    const vector = vectors[position];
    if (!id || !vector) throw new Error(`chunk ${chunk.chunkIndex} is missing its id or vector`);
    const parentId =
      chunk.parentChunkIndex === null ? null : (idByChunkIndex.get(chunk.parentChunkIndex) ?? null);
    if (chunk.parentChunkIndex !== null && parentId === null) {
      throw new Error(`chunk ${chunk.chunkIndex} points at a missing parent`);
    }
    return {
      id,
      parent_chunk_id: parentId,
      chunk_index: chunk.chunkIndex,
      kind: chunk.kind,
      content: chunk.content,
      heading_path: chunk.headingPath,
      page_start: chunk.pageStart,
      page_end: chunk.pageEnd,
      spans: chunk.spans,
      embedding: toVectorLiteral(vector),
    };
  });
}
