import type { SupabaseClient } from "@supabase/supabase-js";
import type { Logger } from "pino";
import { ClaimLostError } from "../claim-lost-error.js";
import { IngestionError } from "../ingestion-error.js";
import {
  claimNextIngestionJob,
  recordIngestionFailure,
  recoverStaleIngestionJobs,
  type ClaimedIngestionJob,
} from "../queue/ingestion-queue.repository.js";
import { computeRetryDelaySeconds, MAX_INGESTION_ATTEMPTS } from "./compute-retry-delay-seconds.js";

interface IngestionWorkerOptions {
  /** Service-role client: the worker reads every user's queue, filtering by each job's user. */
  db: SupabaseClient;
  logger: Logger;
  processJob: (job: ClaimedIngestionJob) => Promise<void>;
  pollIntervalMs: number;
  staleAfterSeconds: number;
}

export interface RunningIngestionWorker {
  /** Finishes the job in progress, then stops polling. */
  stop: () => Promise<void>;
}

function toIngestionError(error: unknown): IngestionError {
  if (error instanceof IngestionError) return error;
  return new IngestionError("INGESTION_FAILED", false, {
    cause: error,
    internalDetail: error instanceof Error ? error.message : String(error),
  });
}

const sleep = (milliseconds: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, milliseconds));

/**
 * Polls the queue one job at a time. Every failure is recorded on the job: permanent ones fail
 * the version with a user-facing code, transient ones are retried with backoff. Stale jobs are
 * recovered before the first claim and then at least twice per stale window, so a busy queue
 * is recovered as well as an idle one.
 */
export function startIngestionWorker(options: IngestionWorkerOptions): RunningIngestionWorker {
  const { db, logger, processJob, pollIntervalMs, staleAfterSeconds } = options;
  const recoveryIntervalMs = (staleAfterSeconds * 1000) / 2;
  let isStopping = false;
  let lastRecoveryAt = Number.NEGATIVE_INFINITY;

  async function recoverIfDue(): Promise<void> {
    if (Date.now() - lastRecoveryAt < recoveryIntervalMs) return;
    lastRecoveryAt = Date.now();
    await recoverStaleIngestionJobs(db, {
      staleAfterSeconds,
      maxAttempts: MAX_INGESTION_ATTEMPTS,
    });
  }

  async function recordFailure(job: ClaimedIngestionJob, error: unknown): Promise<void> {
    if (error instanceof ClaimLostError) {
      logger.info({ jobId: job.jobId, versionId: job.versionId }, "ingestion claim was taken over");
      return;
    }
    const ingestionError = toIngestionError(error);
    const retryAfterSeconds = ingestionError.isPermanent
      ? null
      : computeRetryDelaySeconds(job.attempts);
    logger.warn(
      { jobId: job.jobId, versionId: job.versionId, code: ingestionError.code, retryAfterSeconds },
      "ingestion attempt failed",
    );
    await recordIngestionFailure(db, {
      jobId: job.jobId,
      attempt: job.attempts,
      failureCode: ingestionError.code,
      errorDetail: ingestionError.message,
      retryAfterSeconds,
    });
  }

  async function runOnce(): Promise<boolean> {
    const job = await claimNextIngestionJob(db);
    if (!job) return false;
    logger.info({ jobId: job.jobId, versionId: job.versionId, attempt: job.attempts }, "ingesting");
    try {
      await processJob(job);
    } catch (error) {
      await recordFailure(job, error);
    }
    return true;
  }

  async function pollUntilStopped(): Promise<void> {
    while (!isStopping) {
      try {
        await recoverIfDue();
        const didWork = await runOnce();
        if (!didWork) await sleep(pollIntervalMs);
      } catch (error) {
        logger.error({ err: error }, "ingestion worker poll failed");
        await sleep(pollIntervalMs);
      }
    }
  }

  const finished = pollUntilStopped();
  return {
    stop: async () => {
      isStopping = true;
      await finished;
    },
  };
}
