import type { SupabaseClient } from "@supabase/supabase-js";
import { throwIfDatabaseFailed } from "../../core/supabase/throw-if-database-failed.js";
import { toPassageRow, type ChunkColumns, type PassageRow } from "./passage-row.js";

/** Loads chunks by id as the signed-in user; ids the user doesn't own come back empty. */
export async function fetchChunksById(
  db: SupabaseClient,
  chunkIds: string[],
): Promise<PassageRow[]> {
  if (chunkIds.length === 0) return [];
  const { data, error } = await db
    .from("chunks")
    .select(
      "id, document_id, version_id, parent_chunk_id, kind, content, heading_path, page_start, page_end, spans",
    )
    .in("id", chunkIds);
  throwIfDatabaseFailed(error, "fetch chunks");
  return ((data ?? []) as (ChunkColumns & { id: string })[]).map((row) =>
    toPassageRow(row.id, row),
  );
}
