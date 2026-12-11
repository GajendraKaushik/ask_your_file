import {
  DOCUMENTS_BUCKET,
  type DeletionReceipt,
  type DocumentFileUrlResponse,
  type DocumentSummary,
  type UploadDocumentResponse,
} from "@cwyd/shared";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  countRemainingTotal,
  runDeletionAttempts,
} from "../../core/deletion/run-deletion-attempts.js";
import { countRowsWhere } from "../../core/supabase/count-rows.js";
import { AppError } from "../../core/errors/app-error.js";
import { computeSha256 } from "./compute-sha256.js";
import {
  cancelDocumentUpload,
  findDocumentRow,
  type DocumentRow,
  findStoredVersion,
  countCitingAnswers,
  countDocumentReferences,
  deleteDocumentRow,
  listDocumentRows,
  listStoredFilesUnderAll,
  listVersionRefs,
  markDocumentUploadComplete,
  redactAnswersCitingDocument,
  registerDocumentUpload,
  removeDocumentFile,
  removeDocumentFiles,
  storageFoldersOf,
  storeDocumentFile,
  type VersionRef,
} from "./documents.repository.js";
import { buildVersionLinks } from "../versions/version-links.js";
import { toDocumentSummary, type DocumentSummaryBase } from "./to-document-summary.js";
import { toDocumentTitle } from "./to-document-title.js";
import { validateUploadedFile } from "./upload-validation.js";
import { consumeUserQuota } from "../usage/usage.repository.js";

interface DocumentUpload {
  fileBuffer: Buffer;
  fileName: string;
  /** The browser's own file name (UTF-8); preferred over the multipart filename. */
  title: string | undefined;
  replaceDocumentId: string | undefined;
}

/** Undoes a registration; if that fails too, both errors are kept so neither cause is lost. */
async function rollBackRegistration(
  db: SupabaseClient,
  versionId: string,
  storageError: unknown,
): Promise<void> {
  try {
    await cancelDocumentUpload(db, versionId);
  } catch (rollbackError) {
    throw new AppError("INTERNAL_ERROR", {
      internalDetail: "file write failed and the registration could not be rolled back",
      cause: new AggregateError([storageError, rollbackError]),
    });
  }
}

/**
 * Validates the bytes, registers the upload (caps, duplicates, versioning), stores the file in
 * the user's folder and only then releases it for ingestion. A failed file write is rolled back.
 */
export async function uploadDocument(
  db: SupabaseClient,
  upload: DocumentUpload,
): Promise<UploadDocumentResponse> {
  const { mimeType, fileExtension } = await validateUploadedFile(
    upload.fileBuffer,
    upload.fileName,
  );
  await consumeUserQuota(db, "upload");
  if (upload.replaceDocumentId) await requireReplaceableDocument(db, upload.replaceDocumentId);
  const registration = await registerDocumentUpload(db, {
    title: toDocumentTitle(upload.title ?? upload.fileName),
    sha256: computeSha256(upload.fileBuffer),
    mimeType,
    byteSize: upload.fileBuffer.length,
    fileExtension,
    replaceDocumentId: upload.replaceDocumentId,
  });

  try {
    await storeDocumentFile(db, registration.storagePath, upload.fileBuffer, mimeType);
  } catch (storageError) {
    await rollBackRegistration(db, registration.versionId, storageError);
    throw storageError;
  }
  const isReleased = await markDocumentUploadComplete(db, registration.versionId);
  if (!isReleased) await removeDocumentFile(db, registration.storagePath);

  return {
    documentId: registration.documentId,
    versionId: registration.versionId,
    versionNumber: registration.versionNumber,
    status: isReleased ? "queued" : "cancelled",
  };
}

/** A document that a newer one replaced stays replaced: a new version would make it searchable again. */
async function requireReplaceableDocument(db: SupabaseClient, documentId: string): Promise<void> {
  const row = await findDocumentRow(db, documentId);
  if (row?.superseded_by_document_id) throw new AppError("DOCUMENT_NOT_REPLACEABLE");
}

export async function listDocuments(db: SupabaseClient): Promise<DocumentSummary[]> {
  const rows = await listDocumentRows(db);
  return withVersionLinks(rows, rows.map(toDocumentSummary));
}

/** Links depend on every document the user has, so a single summary is built from the full list too. */
function withVersionLinks(
  rows: DocumentRow[],
  summaries: (DocumentSummaryBase | null)[],
): DocumentSummary[] {
  const links = buildVersionLinks(rows);
  return summaries.flatMap((summary) => {
    if (!summary) return [];
    const { likelyPreviousDocument, replacedDocument } = links.get(summary.id) ?? {
      likelyPreviousDocument: null,
      replacedDocument: null,
    };
    return [{ ...summary, likelyPreviousDocument, replacedDocument }];
  });
}

export async function getDocument(
  db: SupabaseClient,
  documentId: string,
): Promise<DocumentSummary> {
  const rows = await listDocumentRows(db);
  const summary = withVersionLinks(
    rows,
    rows.filter((row) => row.id === documentId).map(toDocumentSummary),
  ).at(0);
  if (!summary) throw new AppError("DOCUMENT_NOT_FOUND");
  return summary;
}

/**
 * Removes the files, redacts the answers that cited the document, then deletes the row (which cascades to
 * versions and chunks), and only then counts what is left. Redaction comes before the row so a failed
 * redaction can still be retried while the document exists. Versions are recorded before the first attempt
 * and again during each one, so a version added during deletion is still cleaned up and counted.
 */
export async function deleteDocumentCompletely(
  db: SupabaseClient,
  documentId: string,
  onAttemptFailed: (error: unknown) => void,
): Promise<DeletionReceipt> {
  const summary = await getDocument(db, documentId);
  const knownVersions = new Map<string, VersionRef>();
  const removedChunkCount = await countRowsWhere(db, "chunks", "document_id", [documentId]);
  const redactedMessageCount = await countCitingAnswers(db, documentId);
  await rememberVersions(db, documentId, knownVersions);
  const removedVersionCount = knownVersions.size;
  const removedFileCount = (
    await listStoredFilesUnderAll(db, storageFoldersOf([...knownVersions.values()]))
  ).length;
  const { attempts, remaining } = await runDeletionAttempts(
    () => removeDocumentLeftovers(db, documentId, knownVersions),
    () => countDocumentReferences(db, documentId, [...knownVersions.values()]),
    onAttemptFailed,
  );
  return {
    documentId,
    title: summary.title,
    removedVersionCount,
    removedFileCount,
    removedChunkCount,
    redactedMessageCount,
    remainingReferenceCount: countRemainingTotal(remaining),
    attempts,
    verifiedAt: new Date().toISOString(),
  };
}

async function rememberVersions(
  db: SupabaseClient,
  documentId: string,
  knownVersions: Map<string, VersionRef>,
): Promise<void> {
  for (const version of await listVersionRefs(db, documentId)) {
    knownVersions.set(version.versionId, version);
  }
}

async function removeDocumentLeftovers(
  db: SupabaseClient,
  documentId: string,
  knownVersions: Map<string, VersionRef>,
): Promise<void> {
  await rememberVersions(db, documentId, knownVersions);
  const versions = [...knownVersions.values()];
  const storedPaths = await listStoredFilesUnderAll(db, storageFoldersOf(versions));
  await removeDocumentFiles(db, [
    ...new Set([...versions.map((version) => version.storagePath), ...storedPaths]),
  ]);
  await redactAnswersCitingDocument(db, documentId);
  if (await findDocumentRow(db, documentId)) await deleteDocumentRow(db, documentId);
}

/** Short enough that a copied link is useless soon after it was shown. */
const FILE_URL_LIFETIME_SECONDS = 60;

/** A link to the stored file, made with the caller's own access, so storage policy decides who gets one. */
export async function getDocumentFileUrl(
  db: SupabaseClient,
  documentId: string,
  versionNumber: number | undefined,
): Promise<DocumentFileUrlResponse> {
  const stored = await findStoredVersion(db, documentId, versionNumber);
  if (!stored) throw new AppError("DOCUMENT_NOT_FOUND");
  const { data, error } = await db.storage
    .from(DOCUMENTS_BUCKET)
    .createSignedUrl(stored.storagePath, FILE_URL_LIFETIME_SECONDS);
  if (error || !data) {
    throw new AppError("INTERNAL_ERROR", {
      internalDetail: `storage: ${error?.message ?? "no url"}`,
    });
  }
  return {
    url: data.signedUrl,
    mimeType: stored.mimeType,
    expiresInSeconds: FILE_URL_LIFETIME_SECONDS,
  };
}
