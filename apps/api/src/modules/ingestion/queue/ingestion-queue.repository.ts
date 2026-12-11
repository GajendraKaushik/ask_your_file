import { SUPPORTED_MIME_TYPES, type ErrorCode, type SupportedMimeType } from "@cwyd/shared";
import type { SupabaseClient } from "@supabase/supabase-js";
import { ClaimLostError } from "../claim-lost-error.js";
import { throwIfDatabaseFailed } from "../../../core/supabase/throw-if-database-failed.js";

export interface ClaimedIngestionJob {
  jobId: string;
  versionId: string;
  documentId: string;
  userId: string;
  storagePath: string;
  mimeType: SupportedMimeType;
  byteSize: number;
  sha256: string;
  attempts: number;
}

interface ClaimedJobRow {
  job_id: string;
  version_id: string;
  document_id: string;
  user_id: string;
  storage_path: string;
  mime_type: string;
  byte_size: number;
  sha256: string;
  attempts: number;
}

function isSupportedMimeType(value: string): value is SupportedMimeType {
  return (SUPPORTED_MIME_TYPES as readonly string[]).includes(value);
}

function toClaimedJob(row: ClaimedJobRow, mimeType: SupportedMimeType): ClaimedIngestionJob {
  return {
    jobId: row.job_id,
    versionId: row.version_id,
    documentId: row.document_id,
    userId: row.user_id,
    storagePath: row.storage_path,
    mimeType,
    byteSize: row.byte_size,
    sha256: row.sha256,
    attempts: row.attempts,
  };
}

/**
 * Returns the next runnable job, now marked processing, or null when the queue is empty. A job
 * whose file type has no parser is failed on the spot: claiming it had already used an attempt.
 */
export async function claimNextIngestionJob(
  db: SupabaseClient,
): Promise<ClaimedIngestionJob | null> {
  const { data: rows, error } = await db.rpc("claim_next_ingestion_job");
  throwIfDatabaseFailed(error, "claim job");
  const [row] = (rows ?? []) as ClaimedJobRow[];
  if (!row) return null;
  if (!isSupportedMimeType(row.mime_type)) {
    await recordIngestionFailure(db, {
      jobId: row.job_id,
      attempt: row.attempts,
      failureCode: "UNSUPPORTED_FILE_TYPE",
      errorDetail: `no parser for ${row.mime_type}`,
      retryAfterSeconds: null,
    });
    return null;
  }
  return toClaimedJob(row, row.mime_type);
}

/** Records a failed attempt. The attempt number fences the write against a newer claim. */
export async function recordIngestionFailure(
  db: SupabaseClient,
  failure: {
    jobId: string;
    attempt: number;
    failureCode: ErrorCode;
    errorDetail: string;
    retryAfterSeconds: number | null;
  },
): Promise<void> {
  const { error } = await db.rpc("record_ingestion_failure", {
    p_job_id: failure.jobId,
    p_attempt: failure.attempt,
    p_failure_code: failure.failureCode,
    p_error_detail: failure.errorDetail,
    p_retry_after_seconds: failure.retryAfterSeconds,
  });
  throwIfDatabaseFailed(error, "record failure");
}

export async function recoverStaleIngestionJobs(
  db: SupabaseClient,
  recovery: { staleAfterSeconds: number; maxAttempts: number },
): Promise<number> {
  const { data: recoveredCount, error } = await db.rpc("recover_stale_ingestion_jobs", {
    p_stale_after_seconds: recovery.staleAfterSeconds,
    p_max_attempts: recovery.maxAttempts,
  });
  throwIfDatabaseFailed(error, "recover stale jobs");
  return Number(recoveredCount ?? 0);
}

/**
 * Keeps a long job from looking stalled: moves the progress forward and refreshes its lock. The
 * update matches only while this attempt still holds the job, so a fenced-out worker finds
 * out here instead of carrying on.
 */
export async function markJobProgress(
  db: SupabaseClient,
  job: ClaimedIngestionJob,
  percent: number,
): Promise<void> {
  const { error: versionError } = await db
    .from("document_versions")
    .update({ progress_percent: percent })
    .eq("id", job.versionId)
    .eq("user_id", job.userId)
    .eq("status", "processing");
  throwIfDatabaseFailed(versionError, "update version progress");

  const { data, error: jobError } = await db
    .from("ingestion_jobs")
    .update({ locked_at: new Date().toISOString() })
    .eq("id", job.jobId)
    .eq("user_id", job.userId)
    .eq("attempts", job.attempts)
    .eq("status", "processing")
    .select("id");
  throwIfDatabaseFailed(jobError, "refresh job lock");
  if ((data ?? []).length === 0) throw new ClaimLostError();
}
