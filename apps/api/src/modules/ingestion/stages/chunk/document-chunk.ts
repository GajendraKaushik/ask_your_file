import type { SourceSpan } from "../../parsed-document.js";

export type ChunkKind = "text" | "table" | "table_row";

/** One retrieval unit. Span offsets are relative to `content`. */
export interface DocumentChunk {
  chunkIndex: number;
  kind: ChunkKind;
  content: string;
  /** "Policy > Refunds > Exceptions": the headings this chunk sits under. */
  headingPath: string;
  pageStart: number;
  pageEnd: number;
  spans: SourceSpan[];
  /** For a table row: the chunkIndex of the table chunk that contains it. */
  parentChunkIndex: number | null;
}
