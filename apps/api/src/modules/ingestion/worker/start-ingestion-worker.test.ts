import type { SupabaseClient } from "@supabase/supabase-js";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createLogger } from "../../../core/logger/create-logger.js";
import { IngestionError } from "../ingestion-error.js";
import * as queue from "../queue/ingestion-queue.repository.js";
import { MAX_INGESTION_ATTEMPTS } from "./compute-retry-delay-seconds.js";
import { startIngestionWorker } from "./start-ingestion-worker.js";

vi.mock("../queue/ingestion-queue.repository.js");

const db = {} as SupabaseClient;
const JOB: queue.ClaimedIngestionJob = {
  jobId: "job-1",
  versionId: "version-1",
  documentId: "document-1",
  userId: "user-1",
  storagePath: "user-1/document-1/v1.pdf",
  mimeType: "application/pdf",
  byteSize: 100,
  sha256: "a".repeat(64),
  attempts: 1,
};
const STALE_AFTER_SECONDS = 600;

/** Starts a worker that claims one job, then finds the queue empty, and stops once it has. */
async function runWorkerOverOneJob(processJob: (job: queue.ClaimedIngestionJob) => Promise<void>) {
  vi.mocked(queue.claimNextIngestionJob).mockResolvedValueOnce(JOB).mockResolvedValue(null);
  const worker = startIngestionWorker({
    db,
    logger: createLogger("silent"),
    processJob,
    pollIntervalMs: 1,
    staleAfterSeconds: STALE_AFTER_SECONDS,
  });
  await vi.waitFor(() => expect(queue.claimNextIngestionJob).toHaveBeenCalledTimes(2));
  await worker.stop();
}

describe("startIngestionWorker", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(queue.recoverStaleIngestionJobs).mockResolvedValue(0);
    vi.mocked(queue.recordIngestionFailure).mockResolvedValue();
  });

  it("processes a claimed job and records no failure when it succeeds", async () => {
    const processJob = vi.fn(async () => undefined);
    await runWorkerOverOneJob(processJob);
    expect(processJob).toHaveBeenCalledWith(JOB);
    expect(queue.recordIngestionFailure).not.toHaveBeenCalled();
  });

  it("recovers stale jobs before the first claim, so a busy queue still gets recovered", async () => {
    await runWorkerOverOneJob(async () => undefined);
    const recoveryOrder = vi.mocked(queue.recoverStaleIngestionJobs).mock.invocationCallOrder[0];
    const firstClaimOrder = vi.mocked(queue.claimNextIngestionJob).mock.invocationCallOrder[0];
    expect(recoveryOrder).toBeLessThan(firstClaimOrder ?? Number.POSITIVE_INFINITY);
    expect(queue.recoverStaleIngestionJobs).toHaveBeenCalledWith(db, {
      staleAfterSeconds: STALE_AFTER_SECONDS,
      maxAttempts: MAX_INGESTION_ATTEMPTS,
    });
  });

  it("fails a version for good on a permanent error, with its user-facing code", async () => {
    await runWorkerOverOneJob(async () => {
      throw new IngestionError("PDF_PASSWORD_PROTECTED", true);
    });
    expect(queue.recordIngestionFailure).toHaveBeenCalledWith(db, {
      jobId: JOB.jobId,
      attempt: JOB.attempts,
      failureCode: "PDF_PASSWORD_PROTECTED",
      errorDetail: "PDF_PASSWORD_PROTECTED",
      retryAfterSeconds: null,
    });
  });

  it("schedules a retry for an unexpected error", async () => {
    await runWorkerOverOneJob(async () => {
      throw new Error("socket hang up");
    });
    expect(queue.recordIngestionFailure).toHaveBeenCalledWith(
      db,
      expect.objectContaining({ failureCode: "INGESTION_FAILED", retryAfterSeconds: 15 }),
    );
  });

  it("keeps polling after the queue itself fails", async () => {
    vi.mocked(queue.claimNextIngestionJob)
      .mockRejectedValueOnce(new Error("database unavailable"))
      .mockResolvedValue(null);
    const worker = startIngestionWorker({
      db,
      logger: createLogger("silent"),
      processJob: vi.fn(),
      pollIntervalMs: 1,
      staleAfterSeconds: STALE_AFTER_SECONDS,
    });
    await vi.waitFor(() => expect(queue.claimNextIngestionJob).toHaveBeenCalledTimes(2));
    await worker.stop();
  });
});
