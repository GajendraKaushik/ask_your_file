import { createHash } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { IngestionError } from "../ingestion-error.js";
import type { ClaimedIngestionJob } from "../queue/ingestion-queue.repository.js";

const DOCUMENTS_BUCKET = "documents";

/**
 * Downloads the job's file and proves it is the file that was registered. While a version is
 * queued its owner could replace the stored object, so size and SHA-256 are re-checked here.
 */
export async function fetchVerifiedDocumentFile(
  db: SupabaseClient,
  job: ClaimedIngestionJob,
): Promise<Buffer> {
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
