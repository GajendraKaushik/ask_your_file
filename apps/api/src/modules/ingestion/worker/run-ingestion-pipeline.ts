import type { SupabaseClient } from "@supabase/supabase-js";
import { IngestionError } from "../ingestion-error.js";
import { buildChunkRows } from "../indexing/build-chunk-rows.js";
import {
  activateDocumentVersion,
  discardVersionChunks,
  findVersionStatus,
  saveVersionChunks,
  saveVersionSignature,
  saveVersionTrustReport,
  type VersionClaim,
} from "../indexing/version-indexing.repository.js";
import { computeMinHashSignature } from "../../../core/similarity/minhash.js";
import { markJobProgress, type ClaimedIngestionJob } from "../queue/ingestion-queue.repository.js";
import { scanDocumentTrust } from "../stages/trust-scan/scan-document-trust.js";
import { chunkParsedDocument } from "../stages/chunk/chunk-parsed-document.js";
import { embedPassages, type PassageEmbedder } from "../stages/embed/embed-passages.js";
import { passageTextForEmbedding } from "../stages/embed/passage-text-for-embedding.js";
import { fetchVerifiedDocumentFile } from "../stages/fetch-verified-document-file.js";
import { parseDocumentFile } from "./parse-document-file.js";

interface IngestionPipelineDependencies {
  db: SupabaseClient;
  embedder: PassageEmbedder;
}

const PROGRESS_AFTER_FETCH = 10;
const PROGRESS_AFTER_PARSE = 40;
const PROGRESS_BEFORE_ACTIVATION = 90;

function claimOf(job: ClaimedIngestionJob): VersionClaim {
  return { versionId: job.versionId, userId: job.userId, attempt: job.attempts };
}

/**
 * Indexes one version without touching the active one: the new chunks are saved inactive and
 * only the final activation switches the document over. Every write is fenced by the claim in
 * the database, so a worker that lost its job changes nothing.
 */
async function indexJobVersion(
  job: ClaimedIngestionJob,
  { db, embedder }: IngestionPipelineDependencies,
): Promise<void> {
  const claim = claimOf(job);
  await markJobProgress(db, job, PROGRESS_AFTER_FETCH);
  const fileBytes = await fetchVerifiedDocumentFile(job, { db });
  const parsed = await parseDocumentFile(job.mimeType, fileBytes);
  await markJobProgress(db, job, PROGRESS_AFTER_PARSE);

  const { document: scanned, report } = scanDocumentTrust(parsed);
  const chunks = chunkParsedDocument(scanned);
  if (chunks.length === 0) throw new IngestionError("DOCUMENT_HAS_NO_TEXT", true);
  const vectors = await embedPassages(chunks.map(passageTextForEmbedding), embedder, () =>
    markJobProgress(db, job, PROGRESS_AFTER_PARSE),
  );

  await discardVersionChunks(db, claim);
  await saveVersionChunks(db, claim, buildChunkRows(chunks, vectors));
  await saveVersionTrustReport(db, claim, report);
  await saveVersionSignature(
    db,
    claim,
    computeMinHashSignature(chunks.map((chunk) => chunk.content).join("\n")),
  );
  await markJobProgress(db, job, PROGRESS_BEFORE_ACTIVATION);
  await activateDocumentVersion(db, claim);
}

/**
 * Runs one job. A version that is no longer processing when the job starts is left alone. Any
 * failure first discards the chunks this attempt holds, then rethrows; the discard is fenced, so
 * it never removes another attempt's chunks.
 */
export async function runIngestionPipeline(
  job: ClaimedIngestionJob,
  dependencies: IngestionPipelineDependencies,
): Promise<void> {
  const { db } = dependencies;
  const status = await findVersionStatus(db, { versionId: job.versionId, userId: job.userId });
  if (status !== "processing") return;
  try {
    await indexJobVersion(job, dependencies);
  } catch (error) {
    await discardVersionChunks(db, claimOf(job));
    throw error;
  }
}
