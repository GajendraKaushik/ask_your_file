import { SUPPORTED_MIME_TYPES, type ErrorCode, type SupportedMimeType } from "@cwyd/shared";
import type { SupabaseClient } from "@supabase/supabase-js";
import { IngestionError } from "../ingestion-error.js";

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

function toClaimedJob(row: ClaimedJobRow): ClaimedIngestionJob {
  if (!isSupportedMimeType(row.mime_type)) {
    throw new IngestionError("INGESTION_FAILED", true, { internalDetail: `mime ${row.mime_type}` });
  }
  return {
    jobId: row.job_id,
    versionId: row.version_id,
    documentId: row.document_id,
    userId: row.user_id,
    storagePath: row.storage_path,
    mimeType: row.mime_type,
    byteSize: row.byte_size,
    sha256: row.sha256,
    attempts: row.attempts,
  };
}

function throwIfDatabaseFailed(error: { message: string } | null, operation: string): void {
  if (error) {
    throw new IngestionError("INGESTION_FAILED", false, {
      internalDetail: `${operation}: ${error.message}`,
    });
  }
}

/** Returns the next runnable job, now marked processing, or null when the queue is empty. */
export async function claimNextIngestionJob(
  db: SupabaseClient,
): Promise<ClaimedIngestionJob | null> {
  const { data: rows, error } = await db.rpc("claim_next_ingestion_job");
  throwIfDatabaseFailed(error, "claim job");
  const [row] = (rows ?? []) as ClaimedJobRow[];
  return row ? toClaimedJob(row) : null;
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
