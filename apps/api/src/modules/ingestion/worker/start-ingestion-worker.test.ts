import type { SupabaseClient } from "@supabase/supabase-js";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createLogger } from "../../../core/logger/create-logger.js";
import { ClaimLostError } from "../claim-lost-error.js";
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

/** The poll loop keeps claiming while idle, so wait for a claim after the job's own claim. */
async function waitForEmptyQueueClaim(claim: typeof queue.claimNextIngestionJob): Promise<void> {
  await vi.waitFor(() => expect(vi.mocked(claim).mock.calls.length).toBeGreaterThanOrEqual(2));
}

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
  await waitForEmptyQueueClaim(queue.claimNextIngestionJob);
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

  it("runs stale-job recovery before the first claim of a worker's life", async () => {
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

  it("records nothing when another attempt has taken the job over", async () => {
    await runWorkerOverOneJob(async () => {
      throw new ClaimLostError();
    });
    expect(queue.recordIngestionFailure).not.toHaveBeenCalled();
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
    await waitForEmptyQueueClaim(queue.claimNextIngestionJob);
    await worker.stop();
  });
});
