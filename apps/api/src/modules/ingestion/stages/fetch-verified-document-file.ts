import { createHash } from "node:crypto";
import { DOCUMENTS_BUCKET } from "@cwyd/shared";
import type { SupabaseClient } from "@supabase/supabase-js";
import { IngestionError } from "../ingestion-error.js";
import type { ClaimedIngestionJob } from "../queue/ingestion-queue.repository.js";

interface FetchDependencies {
  db: SupabaseClient;
}

/**
 * Downloads the job's file and proves it is the file that was registered. While a version is
 * queued its owner could replace the stored object, so size and SHA-256 are re-checked here.
 * The worker's service role can read any object, so the path must sit under the job's own user.
 */
export async function fetchVerifiedDocumentFile(
  job: ClaimedIngestionJob,
  { db }: FetchDependencies,
): Promise<Buffer> {
  if (!job.storagePath.startsWith(`${job.userId}/`)) {
    throw new IngestionError("INGESTION_FAILED", true, {
      internalDetail: "stored path is outside the job's user folder",
    });
  }
  const { data: blob, error } = await db.storage.from(DOCUMENTS_BUCKET).download(job.storagePath);
  if (error || !blob) {
    throw new IngestionError("INGESTION_FAILED", false, {
      internalDetail: `download failed: ${error?.message ?? "empty body"}`,
    });
  }
  const fileBuffer = Buffer.from(await blob.arrayBuffer());
  const sha256 = createHash("sha256").update(fileBuffer).digest("hex");
  if (fileBuffer.length !== job.byteSize || sha256 !== job.sha256) {
    throw new IngestionError("INGESTION_FAILED", true, {
      internalDetail: "stored file does not match the registered size and hash",
    });
  }
  return fileBuffer;
}
