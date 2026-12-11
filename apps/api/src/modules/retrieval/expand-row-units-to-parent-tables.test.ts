import { describe, expect, it, vi } from "vitest";
import type { PassageRow } from "./search-chunks.repository.js";
import { expandRowUnitsToParentTables } from "./expand-row-units-to-parent-tables.js";

function passage(overrides: Partial<PassageRow>): PassageRow {
  return {
    chunkId: "row-1",
    documentId: "doc",
    versionId: "ver",
    parentChunkId: null,
    kind: "text",
    content: "text",
    headingPath: "",
    pageStart: 1,
    pageEnd: 1,
    spans: [],
    ...overrides,
  };
}

const TABLE = passage({ chunkId: "table", kind: "table", content: "Plan | Price" });

describe("expandRowUnitsToParentTables", () => {
  it("replaces a matched row with its table, keeping the best score", async () => {
    const result = await expandRowUnitsToParentTables(
      [
        {
          passage: passage({ chunkId: "row-1", kind: "table_row", parentChunkId: "table" }),
          score: 0.5,
        },
        {
          passage: passage({ chunkId: "row-2", kind: "table_row", parentChunkId: "table" }),
          score: 0.9,
        },
      ],
      async () => [TABLE],
    );
    expect(result).toEqual([{ passage: TABLE, score: 0.9 }]);
  });

  it("uses a parent already among the candidates without fetching it", async () => {
    const fetch = vi.fn(async () => []);
    await expandRowUnitsToParentTables(
      [
        { passage: TABLE, score: 0.2 },
        {
          passage: passage({ chunkId: "row-1", kind: "table_row", parentChunkId: "table" }),
          score: 0.7,
        },
      ],
      fetch,
    );
    expect(fetch).toHaveBeenCalledWith([]);
  });

  it("leaves ordinary passages untouched", async () => {
    const plain = passage({ chunkId: "p" });
    await expect(
      expandRowUnitsToParentTables([{ passage: plain, score: 1 }], async () => []),
    ).resolves.toEqual([{ passage: plain, score: 1 }]);
  });
});
