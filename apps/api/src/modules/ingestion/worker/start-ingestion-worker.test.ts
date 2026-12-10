import type { SupabaseClient } from "@supabase/supabase-js";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createLogger } from "../../../core/logger/create-logger.js";
import { IngestionError } from "../ingestion-error.js";
import * as queue from "../queue/ingestion-queue.repository.js";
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

async function runWorkerUntilQueueIsEmpty(processJob: (job: queue.ClaimedIngestionJob) => Promise<void>) {
  vi.mocked(queue.claimNextIngestionJob).mockResolvedValueOnce(JOB).mockResolvedValue(null);
  const worker = startIngestionWorker({
    db,
    logger: createLogger("silent"),
    processJob,
    pollIntervalMs: 1,
    staleAfterSeconds: 600,
  });
  await vi.waitFor(() => expect(queue.recoverStaleIngestionJobs).toHaveBeenCalled());
  await worker.stop();
}

describe("startIngestionWorker", () => {
  beforeEach(() => {
    vi.mocked(queue.recoverStaleIngestionJobs).mockResolvedValue(0);
    vi.mocked(queue.recordIngestionFailure).mockResolvedValue();
  });

  it("processes a claimed job and records no failure when it succeeds", async () => {
    const processJob = vi.fn(async () => undefined);
    await runWorkerUntilQueueIsEmpty(processJob);
    expect(processJob).toHaveBeenCalledWith(JOB);
    expect(queue.recordIngestionFailure).not.toHaveBeenCalled();
  });

  it("fails a version for good on a permanent error, with its user-facing code", async () => {
    await runWorkerUntilQueueIsEmpty(async () => {
      throw new IngestionError("PDF_PASSWORD_PROTECTED", true);
    });
    expect(queue.recordIngestionFailure).toHaveBeenCalledWith(db, {
      jobId: JOB.jobId,
      failureCode: "PDF_PASSWORD_PROTECTED",
      errorDetail: "PDF_PASSWORD_PROTECTED",
      retryAfterSeconds: null,
    });
  });

  it("schedules a retry for an unexpected error", async () => {
    await runWorkerUntilQueueIsEmpty(async () => {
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
      staleAfterSeconds: 600,
    });
    await vi.waitFor(() => expect(queue.claimNextIngestionJob).toHaveBeenCalledTimes(2));
    await worker.stop();
  });
});
