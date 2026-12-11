import type { SupabaseClient } from "@supabase/supabase-js";
import type { TrustReport } from "@cwyd/shared";
import { ClaimLostError } from "../claim-lost-error.js";
import { throwIfDatabaseFailed } from "../../../core/supabase/throw-if-database-failed.js";
import type { ChunkRow } from "./build-chunk-rows.js";

/** Rows per call: keeps each request well inside the API's body limits. */
const CHUNK_ROW_BATCH_SIZE = 100;
const CLAIM_LOST_MESSAGE = "CLAIM_LOST";

/** The job attempt that holds the version. Every write below is fenced by it in the database. */
export interface VersionClaim {
  versionId: string;
  userId: string;
  attempt: number;
}

/** Maps the database's refusal to a ClaimLostError, and any other failure to a transient error. */
function throwIfDatabaseFailedOrClaimLost(
  error: { message: string } | null,
  operation: string,
): void {
  if (error?.message === CLAIM_LOST_MESSAGE) throw new ClaimLostError();
  throwIfDatabaseFailed(error, operation);
}

/** The version's current status, or null when the version (and its document) no longer exists. */
export async function findVersionStatus(
  db: SupabaseClient,
  { versionId, userId }: { versionId: string; userId: string },
): Promise<string | null> {
  const { data, error } = await db
    .from("document_versions")
    .select("status")
    .eq("id", versionId)
    .eq("user_id", userId)
    .maybeSingle();
  throwIfDatabaseFailed(error, "read version status");
  return (data as { status: string } | null)?.status ?? null;
}

export async function saveVersionChunks(
  db: SupabaseClient,
  claim: VersionClaim,
  rows: ChunkRow[],
): Promise<void> {
  for (let start = 0; start < rows.length; start += CHUNK_ROW_BATCH_SIZE) {
    const { error } = await db.rpc("save_version_chunks", {
      p_version_id: claim.versionId,
      p_user_id: claim.userId,
      p_attempt: claim.attempt,
      p_rows: rows.slice(start, start + CHUNK_ROW_BATCH_SIZE),
    });
    throwIfDatabaseFailedOrClaimLost(error, "save version chunks");
  }
}

/** Deletes the version's chunks when the claim is held; a fenced-out call deletes nothing. */
export async function discardVersionChunks(db: SupabaseClient, claim: VersionClaim): Promise<void> {
  const { error } = await db.rpc("discard_version_chunks", {
    p_version_id: claim.versionId,
    p_user_id: claim.userId,
    p_attempt: claim.attempt,
  });
  throwIfDatabaseFailedOrClaimLost(error, "discard version chunks");
}

/** Stores the trust report on the version being indexed; the claim is checked in the database. */
export async function saveVersionTrustReport(
  db: SupabaseClient,
  claim: VersionClaim,
  report: TrustReport,
): Promise<void> {
  const { error } = await db.rpc("save_version_trust_report", {
    p_version_id: claim.versionId,
    p_user_id: claim.userId,
    p_attempt: claim.attempt,
    p_report: report,
  });
  throwIfDatabaseFailedOrClaimLost(error, "save version trust report");
}

/** Makes the version the active one in a single transaction; see the indexing migration. */
export async function activateDocumentVersion(
  db: SupabaseClient,
  claim: VersionClaim,
): Promise<void> {
  const { error } = await db.rpc("activate_document_version", {
    p_version_id: claim.versionId,
    p_user_id: claim.userId,
    p_attempt: claim.attempt,
  });
  throwIfDatabaseFailedOrClaimLost(error, "activate document version");
}

export async function saveVersionSignature(
  db: SupabaseClient,
  claim: VersionClaim,
  signature: number[],
): Promise<void> {
  const { error } = await db.rpc("save_version_signature", {
    p_version_id: claim.versionId,
    p_user_id: claim.userId,
    p_attempt: claim.attempt,
    p_signature: signature,
  });
  throwIfDatabaseFailedOrClaimLost(error, "save version signature");
}
