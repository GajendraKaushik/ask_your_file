import { ModelUnavailableError } from "../../core/models/model-unavailable-error.js";
import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it, vi } from "vitest";
import { createEvidenceRetriever } from "./create-evidence-retriever.js";

const CHUNK_ID = "c1000000-0000-4000-8000-000000000001";

/** A client whose RPC returns one search hit and whose table reads report one ready version. */
function fakeDb() {
  const rpc = vi.fn(async () => ({
    data: [
      {
        chunk_id: CHUNK_ID,
        document_id: "d1000000-0000-4000-8000-000000000001",
        version_id: "v1000000-0000-4000-8000-000000000001",
        parent_chunk_id: null,
        kind: "text",
        content: "Refunds are issued within 14 days.",
        heading_path: "Refunds",
        page_start: 2,
        page_end: 2,
        spans: [],
        vector_rank: 1,
        keyword_rank: null,
      },
    ],
    error: null,
  }));
  const chain = {
    select: () => chain,
    eq: () => chain,
    in: () => chain,
    then: (resolve: (value: unknown) => void) => resolve({ count: 1, data: [], error: null }),
  };
  return { db: { rpc, from: () => chain } as unknown as SupabaseClient, rpc };
}

describe("createEvidenceRetriever", () => {
  it("searches as the signed-in user and returns the reranked passage with its page", async () => {
    const { db, rpc } = fakeDb();
    const retrieve = createEvidenceRetriever({
      embedder: async (texts) => texts.map(() => [1, 0]),
      reranker: async (_query, passages) => passages.map(() => 4.2),
    });

    const result = await retrieve(db, "How long is the refund window?");

    expect(rpc).toHaveBeenCalledWith(
      "search_chunks_hybrid",
      expect.objectContaining({
        query_text: "How long is the refund window?",
        match_count: 20,
        filter_document_ids: null,
      }),
    );
    expect(result.strength).toBe("sufficient");
    expect(result.passages).toEqual([
      expect.objectContaining({ chunkId: CHUNK_ID, pageStart: 2, score: 4.2 }),
    ]);
  });
});

describe("createEvidenceRetriever model failure", () => {
  it("reports a model that cannot load as the retryable embedding error", async () => {
    const { db } = fakeDb();
    const retrieve = createEvidenceRetriever({
      embedder: async () => {
        throw new ModelUnavailableError(new Error("download reset"));
      },
      reranker: async () => [],
    });
    await expect(retrieve(db, "refund window")).rejects.toMatchObject({
      code: "EMBEDDING_MODEL_UNAVAILABLE",
      httpStatus: 503,
    });
  });
});
