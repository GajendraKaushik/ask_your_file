import { createHash } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";
import type { ClaimedIngestionJob } from "../queue/ingestion-queue.repository.js";
import { fetchVerifiedDocumentFile } from "./fetch-verified-document-file.js";

const FILE = Buffer.from("registered file contents");

function createJob(overrides: Partial<ClaimedIngestionJob> = {}): ClaimedIngestionJob {
  return {
    jobId: "job-1",
    versionId: "version-1",
    documentId: "document-1",
    userId: "user-1",
    storagePath: "user-1/document-1/v1.txt",
    mimeType: "text/plain",
    byteSize: FILE.length,
    sha256: createHash("sha256").update(FILE).digest("hex"),
    attempts: 1,
    ...overrides,
  };
}

function createDbServing(storedBytes: Buffer | null) {
  return {
    storage: {
      from: () => ({
        download: async () =>
          storedBytes
            ? { data: new Blob([storedBytes]), error: null }
            : { data: null, error: { message: "timeout" } },
      }),
    },
  } as unknown as SupabaseClient;
}

describe("fetchVerifiedDocumentFile", () => {
  it("returns the file when it matches the registration", async () => {
    expect(await fetchVerifiedDocumentFile(createJob(), { db: createDbServing(FILE) })).toEqual(
      FILE,
    );
  });

  it("refuses for good a file whose size changed after registration", async () => {
    const larger = Buffer.concat([FILE, Buffer.from(" with more bytes")]);
    await expect(
      fetchVerifiedDocumentFile(createJob(), { db: createDbServing(larger) }),
    ).rejects.toMatchObject({ code: "INGESTION_FAILED", isPermanent: true });
  });

  it("refuses for good a file with different contents after registration", async () => {
    const swapped = Buffer.from("different contents of another length");
    await expect(
      fetchVerifiedDocumentFile(createJob({ byteSize: swapped.length }), {
        db: createDbServing(swapped),
      }),
    ).rejects.toMatchObject({ code: "INGESTION_FAILED", isPermanent: true });
  });

  it("refuses a storage path outside the job's own user folder", async () => {
    await expect(
      fetchVerifiedDocumentFile(createJob({ storagePath: "user-2/document-1/v1.txt" }), {
        db: createDbServing(FILE),
      }),
    ).rejects.toMatchObject({ code: "INGESTION_FAILED", isPermanent: true });
  });

  it("treats a failed download as worth retrying", async () => {
    await expect(
      fetchVerifiedDocumentFile(createJob(), { db: createDbServing(null) }),
    ).rejects.toMatchObject({
      code: "INGESTION_FAILED",
      isPermanent: false,
    });
  });
});
