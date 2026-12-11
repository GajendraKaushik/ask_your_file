import type { SupabaseClient } from "@supabase/supabase-js";
import { toAppErrorFromDatabase } from "../documents/documents.repository.js";
import type { ChunkRow } from "./build-version-sections.js";

const CHUNK_PAGE_SIZE = 1000;

/** Every chunk of one version. Pages are read in turn, because one request returns at most a page of rows. */
export async function listVersionChunks(
  db: SupabaseClient,
  versionId: string,
): Promise<ChunkRow[]> {
  const chunks: ChunkRow[] = [];
  for (let from = 0; ; from += CHUNK_PAGE_SIZE) {
    const { data, error } = await db
      .from("chunks")
      .select("heading_path, content, embedding")
      .eq("version_id", versionId)
      .order("chunk_index", { ascending: true })
      .order("id", { ascending: true })
      .range(from, from + CHUNK_PAGE_SIZE - 1);
    if (error) throw toAppErrorFromDatabase(error);
    const page = (data ?? []) as ChunkRow[];
    chunks.push(...page);
    if (page.length < CHUNK_PAGE_SIZE) return chunks;
  }
}

export async function keepDocumentsSeparate(
  db: SupabaseClient,
  documentId: string,
  previousDocumentId: string,
): Promise<void> {
  const { error } = await db.rpc("keep_documents_separate", {
    p_document_id: documentId,
    p_previous_document_id: previousDocumentId,
  });
  if (error) throw toAppErrorFromDatabase(error);
}

export async function replacePreviousDocument(
  db: SupabaseClient,
  documentId: string,
  previousDocumentId: string,
): Promise<void> {
  const { error } = await db.rpc("replace_previous_document", {
    p_document_id: documentId,
    p_previous_document_id: previousDocumentId,
  });
  if (error) throw toAppErrorFromDatabase(error);
}
