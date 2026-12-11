import type { SupabaseClient } from "@supabase/supabase-js";
import { AppError } from "../../core/errors/app-error.js";
import type { VersionRef } from "../documents/documents.repository.js";

/**
 * The service client bypasses Row-Level Security, so every query here filters by the owning user's id.
 * Account deletion is the only other place that may use it.
 */
export async function listOwnedVersionRefs(
  db: SupabaseClient,
  userId: string,
): Promise<VersionRef[]> {
  const { data, error } = await db
    .from("document_versions")
    .select("id, storage_path")
    .eq("user_id", userId);
  if (error) throw new AppError("INTERNAL_ERROR", { internalDetail: `versions: ${error.message}` });
  return (data ?? []).map((row) => ({ versionId: row.id, storagePath: row.storage_path }));
}

export async function deleteOwnedRows(
  db: SupabaseClient,
  table: "documents" | "chats",
  userId: string,
): Promise<void> {
  const { error } = await db.from(table).delete().eq("user_id", userId);
  if (error)
    throw new AppError("INTERNAL_ERROR", { internalDetail: `delete ${table}: ${error.message}` });
}

/** Whether the sign-in account still exists; a 404 means it is already gone. */
export async function authAccountExists(db: SupabaseClient, userId: string): Promise<boolean> {
  const { error } = await db.auth.admin.getUserById(userId);
  if (error?.status === 404) return false;
  if (error) throw new AppError("INTERNAL_ERROR", { internalDetail: `auth: ${error.message}` });
  return true;
}

export async function deleteAuthAccount(db: SupabaseClient, userId: string): Promise<void> {
  const { error } = await db.auth.admin.deleteUser(userId);
  if (error) throw new AppError("INTERNAL_ERROR", { internalDetail: `auth: ${error.message}` });
}
