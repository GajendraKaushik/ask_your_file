import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it, vi } from "vitest";
import { ClaimLostError } from "../claim-lost-error.js";
import {
  claimNextIngestionJob,
  markJobProgress,
  type ClaimedIngestionJob,
} from "./ingestion-queue.repository.js";

const JOB: ClaimedIngestionJob = {
  jobId: "b1000000-0000-4000-8000-000000000001",
  versionId: "a1000000-0000-4000-8000-000000000001",
  documentId: "a0000000-0000-4000-8000-00000000000d",
  userId: "aaaaaaaa-0000-4000-8000-000000000001",
  storagePath: "aaaaaaaa-0000-4000-8000-000000000001/a/v1.pdf",
  mimeType: "application/pdf",
  byteSize: 100,
  sha256: "a".repeat(64),
  attempts: 1,
};

/** A query that resolves to `result` however it is chained, like the supabase-js builder. */
function queryBuilder(result: { data: unknown; error: { message: string } | null }) {
  const builder: Record<string, unknown> = {};
  for (const method of ["update", "eq", "select", "maybeSingle"]) {
    builder[method] = () => builder;
  }
  builder.then = (resolve: (value: unknown) => void) => resolve(result);
  return builder;
}

function fakeDb(queries: ReturnType<typeof queryBuilder>[], rpc = vi.fn()) {
  const from = vi.fn(() => queries.shift());
  return { db: { from, rpc } as unknown as SupabaseClient, from, rpc };
}

describe("markJobProgress", () => {
  it("throws ClaimLostError when no job row matches the attempt that holds it", async () => {
    const { db } = fakeDb([
      queryBuilder({ data: [], error: null }),
      queryBuilder({ data: [], error: null }),
    ]);
    await expect(markJobProgress(db, JOB, 50)).rejects.toBeInstanceOf(ClaimLostError);
  });

  it("succeeds while the attempt still holds the job", async () => {
    const { db } = fakeDb([
      queryBuilder({ data: [], error: null }),
      queryBuilder({ data: [{ id: JOB.jobId }], error: null }),
    ]);
    await expect(markJobProgress(db, JOB, 50)).resolves.toBeUndefined();
  });
});

describe("claimNextIngestionJob", () => {
  it("fails a job whose file type has no parser instead of leaving it processing", async () => {
    const row = {
      job_id: JOB.jobId,
      version_id: JOB.versionId,
      document_id: JOB.documentId,
      user_id: JOB.userId,
      storage_path: JOB.storagePath,
      mime_type: "image/png",
      byte_size: 100,
      sha256: JOB.sha256,
      attempts: 1,
    };
    const rpc = vi
      .fn()
      .mockResolvedValueOnce({ data: [row], error: null })
      .mockResolvedValueOnce({ data: null, error: null });
    const { db } = fakeDb([], rpc);

    await expect(claimNextIngestionJob(db)).resolves.toBeNull();
    expect(rpc).toHaveBeenLastCalledWith("record_ingestion_failure", {
      p_job_id: JOB.jobId,
      p_attempt: 1,
      p_failure_code: "UNSUPPORTED_FILE_TYPE",
      p_error_detail: "no parser for image/png",
      p_retry_after_seconds: null,
    });
  });
});
