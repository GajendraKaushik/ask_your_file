import { describe, expect, it, vi } from "vitest";
import { AppError } from "../../core/errors/app-error.js";
import type { PassageRow, SearchedPassage } from "./search-chunks.repository.js";
import { retrieveEvidence, type EvidenceRetrieverDependencies } from "./retrieve-evidence.js";

function searched(id: number, vectorRank: number): SearchedPassage {
  return {
    chunkId: `chunk-${id}`,
    documentId: "doc",
    versionId: "ver",
    parentChunkId: null,
    kind: "text",
    content: `passage ${id}`,
    headingPath: "",
    pageStart: 1,
    pageEnd: 1,
    spans: [],
    vectorRank,
    keywordRank: null,
  };
}

function dependencies(
  overrides: Partial<EvidenceRetrieverDependencies> = {},
): EvidenceRetrieverDependencies {
  const found = Array.from({ length: 8 }, (_, index) => searched(index + 1, index + 1));
  return {
    hasReadyDocuments: async () => true,
    embedQuery: async () => [0.1],
    searchChunks: vi.fn(async () => found),
    fetchChunks: async (): Promise<PassageRow[]> => [],
    // Reverse the fused order so the reranker, not the search, decides the top passages.
    rerank: async (_query, passages) => passages.map((_, index) => index + 1),
    ...overrides,
  };
}

describe("retrieveEvidence", () => {
  it("refuses with NO_READY_DOCUMENTS and does not search when the user has nothing ready", async () => {
    const deps = dependencies({ hasReadyDocuments: async () => false });
    const error = await retrieveEvidence("refund window", deps).catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(AppError);
    expect((error as AppError).code).toBe("NO_READY_DOCUMENTS");
    expect(deps.searchChunks).not.toHaveBeenCalled();
  });

  it("does not search a question made only of stopwords", async () => {
    const deps = dependencies();
    const result = await retrieveEvidence("the and of?", deps);
    expect(result).toEqual({ strength: "none", passages: [], candidateCount: 0 });
    expect(deps.searchChunks).not.toHaveBeenCalled();
  });

  it("returns the top six passages by reranker score, with their scores", async () => {
    const result = await retrieveEvidence("refund window", dependencies());
    expect(result.passages).toHaveLength(6);
    expect(result.passages.map((passage) => passage.score)).toEqual([8, 7, 6, 5, 4, 3]);
    expect(result.passages[0]?.chunkId).toBe("chunk-8");
  });

  it("grades the evidence from the top reranker score", async () => {
    const weak = dependencies({ rerank: async (_q, passages) => passages.map(() => -2) });
    expect((await retrieveEvidence("refund window", weak)).strength).toBe("weak");
    const none = dependencies({ rerank: async (_q, passages) => passages.map(() => -13) });
    expect((await retrieveEvidence("refund window", none)).strength).toBe("none");
  });

  it("passes the document filter to the search, including an empty list", async () => {
    const deps = dependencies();
    await retrieveEvidence("refund window", deps, { documentIds: ["doc-1"] });
    expect(deps.searchChunks).toHaveBeenLastCalledWith(
      expect.objectContaining({ documentIds: ["doc-1"] }),
    );
  });

  it("returns no evidence when the filter matches nothing", async () => {
    const deps = dependencies({ searchChunks: async () => [] });
    expect(await retrieveEvidence("refund window", deps)).toEqual({
      strength: "none",
      passages: [],
      candidateCount: 0,
    });
  });
});

describe("retrieveEvidence empty document filter", () => {
  it("passes an empty filter through so it matches no documents", async () => {
    const deps = dependencies();
    await retrieveEvidence("refund window", deps, { documentIds: [] });
    expect(deps.searchChunks).toHaveBeenCalledWith(expect.objectContaining({ documentIds: [] }));
  });
});
