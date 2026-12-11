import { describe, expect, it } from "vitest";
import type { DocumentChunk } from "../stages/chunk/document-chunk.js";
import { buildChunkRows } from "./build-chunk-rows.js";

function chunk(overrides: Partial<DocumentChunk>): DocumentChunk {
  return {
    chunkIndex: 0,
    kind: "text",
    content: "text",
    headingPath: "",
    pageStart: 1,
    pageEnd: 1,
    spans: [],
    parentChunkIndex: null,
    ...overrides,
  };
}

describe("buildChunkRows", () => {
  it("points a table row at the id of its table chunk", () => {
    const rows = buildChunkRows(
      [
        chunk({ chunkIndex: 0, kind: "table" }),
        chunk({ chunkIndex: 1, kind: "table_row", parentChunkIndex: 0 }),
      ],
      [[1], [0]],
    );
    expect(rows[1]?.parent_chunk_id).toBe(rows[0]?.id);
    expect(rows[0]?.parent_chunk_id).toBeNull();
  });

  it("writes each vector as a bracketed literal for pgvector", () => {
    const [row] = buildChunkRows([chunk({})], [[0.25, -0.5]]);
    expect(row?.embedding).toBe("[0.25,-0.5]");
  });

  it("refuses a table row whose parent is missing", () => {
    expect(() =>
      buildChunkRows([chunk({ chunkIndex: 1, kind: "table_row", parentChunkIndex: 9 })], [[1]]),
    ).toThrow(/missing parent/);
  });
});
