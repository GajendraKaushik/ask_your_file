import type { SupabaseClient } from "@supabase/supabase-js";
import { throwIfDatabaseFailed } from "../../core/supabase/throw-if-database-failed.js";

/** True when the signed-in user has at least one active version to search. */
export async function hasReadyDocuments(db: SupabaseClient): Promise<boolean> {
  const { count, error } = await db
    .from("document_versions")
    .select("id", { count: "exact", head: true })
    .eq("is_active", true);
  throwIfDatabaseFailed(error, "count ready documents");
  return (count ?? 0) > 0;
}
