import type { SupabaseClient } from "@supabase/supabase-js";
import { throwIfDatabaseFailed } from "../../core/supabase/throw-if-database-failed.js";
import { toPassageRow, type ChunkColumns, type PassageRow } from "./passage-row.js";

export type { PassageRow };

/** A passage found by search, with its rank in each list (null when that search missed it). */
export interface SearchedPassage extends PassageRow {
  vectorRank: number | null;
  keywordRank: number | null;
}

interface SearchRow extends ChunkColumns {
  chunk_id: string;
  vector_rank: number | null;
  keyword_rank: number | null;
}

/** Runs the hybrid search as the signed-in user; RLS and the function both keep it to their chunks. */
export async function searchChunksHybrid(
  db: SupabaseClient,
  args: { queryVector: number[]; queryText: string; limit: number; documentIds: string[] | null },
): Promise<SearchedPassage[]> {
  const { data, error } = await db.rpc("search_chunks_hybrid", {
    query_embedding: `[${args.queryVector.join(",")}]`,
    query_text: args.queryText,
    match_count: args.limit,
    filter_document_ids: args.documentIds,
  });
  throwIfDatabaseFailed(error, "search chunks");
  return ((data ?? []) as SearchRow[]).map(toSearchedPassage);
}

function toSearchedPassage(row: SearchRow): SearchedPassage {
  return {
    ...toPassageRow(row.chunk_id, row),
    vectorRank: row.vector_rank,
    keywordRank: row.keyword_rank,
  };
}
