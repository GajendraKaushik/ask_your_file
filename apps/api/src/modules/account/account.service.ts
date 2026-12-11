import type { AccountDeletionReceipt } from "@cwyd/shared";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { DeletionCounts } from "../../core/deletion/deletion-counts.js";
import {
  countRemainingTotal,
  NOTHING_REMAINING,
  runDeletionAttempts,
} from "../../core/deletion/run-deletion-attempts.js";
import { countRowsWhere } from "../../core/supabase/count-rows.js";
import {
  countExistingStoredFiles,
  removeDocumentFiles,
  type VersionRef,
} from "../documents/documents.repository.js";
import {
  authAccountExists,
  deleteAuthAccount,
  deleteOwnedRows,
  listOwnedVersionRefs,
} from "./account.repository.js";

/**
 * Removes every file, document and chat the user owns, then the sign-in account, and reports what is
 * still left. Counts are taken before the first attempt and again after each one, so the receipt
 * states the outcome rather than assuming it.
 */
export async function deleteAccount(
  db: SupabaseClient,
  userId: string,
): Promise<AccountDeletionReceipt> {
  const knownVersions = new Map<string, VersionRef>();
  const removedDocumentCount = await countRowsWhere(db, "documents", "user_id", [userId]);
  const removedChatCount = await countRowsWhere(db, "chats", "user_id", [userId]);
  await rememberVersions(db, userId, knownVersions);
  const { attempts, remaining } = await runDeletionAttempts(
    () => removeAccountLeftovers(db, userId, knownVersions),
    () => countAccountReferences(db, userId, [...knownVersions.values()]),
  );
  return {
    removedDocumentCount,
    removedFileCount: knownVersions.size,
    removedChatCount,
    remainingReferenceCount: countRemainingTotal(remaining),
    attempts,
    verifiedAt: new Date().toISOString(),
  };
}

async function rememberVersions(
  db: SupabaseClient,
  userId: string,
  knownVersions: Map<string, VersionRef>,
): Promise<void> {
  for (const version of await listOwnedVersionRefs(db, userId)) {
    knownVersions.set(version.versionId, version);
  }
}

async function removeAccountLeftovers(
  db: SupabaseClient,
  userId: string,
  knownVersions: Map<string, VersionRef>,
): Promise<void> {
  await rememberVersions(db, userId, knownVersions);
  await removeDocumentFiles(
    db,
    [...knownVersions.values()].map((version) => version.storagePath),
  );
  await deleteOwnedRows(db, "documents", userId);
  await deleteOwnedRows(db, "chats", userId);
  if (await authAccountExists(db, userId)) await deleteAuthAccount(db, userId);
}

async function countAccountReferences(
  db: SupabaseClient,
  userId: string,
  versions: VersionRef[],
): Promise<DeletionCounts> {
  return {
    ...NOTHING_REMAINING,
    documents: await countRowsWhere(db, "documents", "user_id", [userId]),
    versions: await countRowsWhere(db, "document_versions", "user_id", [userId]),
    chunks: await countRowsWhere(db, "chunks", "user_id", [userId]),
    ingestionJobs: await countRowsWhere(db, "ingestion_jobs", "user_id", [userId]),
    chats: await countRowsWhere(db, "chats", "user_id", [userId]),
    storedFiles: await countExistingStoredFiles(
      db,
      versions.map((version) => version.storagePath),
    ),
    authAccounts: (await authAccountExists(db, userId)) ? 1 : 0,
  };
}
