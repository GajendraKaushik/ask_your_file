import type { AccountDeletionReceipt } from "@cwyd/shared";
import type { SupabaseClient } from "@supabase/supabase-js";
import { NOTHING_REMAINING, type DeletionCounts } from "../../core/deletion/deletion-counts.js";
import {
  countRemainingTotal,
  runDeletionAttempts,
} from "../../core/deletion/run-deletion-attempts.js";
import { countRowsWhere } from "../../core/supabase/count-rows.js";
import { listStoredFilesUnder, removeDocumentFiles } from "../documents/documents.repository.js";
import { authAccountExists, deleteAuthAccount, deleteOwnedRows } from "./account.repository.js";

/**
 * Removes every file, document and chat the user owns, then the sign-in account, and reports what is
 * still left. Files are found by listing the user's own storage folder, so none is missed because a row
 * pointing to it is gone. Counts are taken before the first attempt and after each one.
 */
export async function deleteAccount(
  db: SupabaseClient,
  userId: string,
  onAttemptFailed: (error: unknown) => void,
): Promise<AccountDeletionReceipt> {
  const removedDocumentCount = await countRowsWhere(db, "documents", "user_id", [userId]);
  const removedChatCount = await countRowsWhere(db, "chats", "user_id", [userId]);
  const removedFileCount = (await listStoredFilesUnder(db, userId)).length;
  const { attempts, remaining } = await runDeletionAttempts(
    () => removeAccountLeftovers(db, userId),
    () => countAccountReferences(db, userId),
    onAttemptFailed,
  );
  return {
    removedDocumentCount,
    removedFileCount,
    removedChatCount,
    remainingReferenceCount: countRemainingTotal(remaining),
    attempts,
    verifiedAt: new Date().toISOString(),
  };
}

async function removeAccountLeftovers(db: SupabaseClient, userId: string): Promise<void> {
  await removeDocumentFiles(db, await listStoredFilesUnder(db, userId));
  await deleteOwnedRows(db, "documents", userId);
  await deleteOwnedRows(db, "chats", userId);
  if (await authAccountExists(db, userId)) await deleteAuthAccount(db, userId);
}

async function countAccountReferences(db: SupabaseClient, userId: string): Promise<DeletionCounts> {
  return {
    ...NOTHING_REMAINING,
    documents: await countRowsWhere(db, "documents", "user_id", [userId]),
    versions: await countRowsWhere(db, "document_versions", "user_id", [userId]),
    chunks: await countRowsWhere(db, "chunks", "user_id", [userId]),
    ingestionJobs: await countRowsWhere(db, "ingestion_jobs", "user_id", [userId]),
    chats: await countRowsWhere(db, "chats", "user_id", [userId]),
    storedFiles: (await listStoredFilesUnder(db, userId)).length,
    authAccounts: (await authAccountExists(db, userId)) ? 1 : 0,
  };
}
