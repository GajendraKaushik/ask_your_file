import type { SourceSpan } from "../ingestion/parsed-document.js";

/** A stored chunk as the retrieval code reads it. */
export interface PassageRow {
  chunkId: string;
  documentId: string;
  versionId: string;
  parentChunkId: string | null;
  kind: string;
  content: string;
  headingPath: string;
  pageStart: number;
  pageEnd: number;
  spans: SourceSpan[];
}

/** The chunk columns as the database returns them, for search results and direct reads alike. */
export interface ChunkColumns {
  document_id: string;
  version_id: string;
  parent_chunk_id: string | null;
  kind: string;
  content: string;
  heading_path: string;
  page_start: number;
  page_end: number;
  spans: SourceSpan[];
}

export function toPassageRow(chunkId: string, row: ChunkColumns): PassageRow {
  return {
    chunkId,
    documentId: row.document_id,
    versionId: row.version_id,
    parentChunkId: row.parent_chunk_id,
    kind: row.kind,
    content: row.content,
    headingPath: row.heading_path,
    pageStart: row.page_start,
    pageEnd: row.page_end,
    spans: row.spans,
  };
}
