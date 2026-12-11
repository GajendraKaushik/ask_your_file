import { DOCUMENTS_BUCKET, isErrorCode, type SupportedMimeType } from "@cwyd/shared";
import type { PostgrestError, SupabaseClient } from "@supabase/supabase-js";
import { AppError } from "../../core/errors/app-error.js";
import { countRowsWhere } from "../../core/supabase/count-rows.js";
import { NOTHING_REMAINING, type DeletionCounts } from "../../core/deletion/deletion-counts.js";

const BUSINESS_RULE_SQLSTATE = "P0001";

interface UploadRegistrationInput {
  title: string;
  sha256: string;
  mimeType: SupportedMimeType;
  byteSize: number;
  fileExtension: string;
  replaceDocumentId: string | undefined;
}

interface UploadRegistration {
  documentId: string;
  versionId: string;
  versionNumber: number;
  storagePath: string;
}

export interface VersionRow {
  id: string;
  version_number: number;
  status: string;
  failure_code: string | null;
  progress_percent: number;
  mime_type: string;
  page_count: number | null;
  trust_report: unknown;
  change_summary: unknown;
  is_active: boolean;
  created_at: string;
  minhash_signature: number[] | null;
}

export interface DocumentRow {
  id: string;
  title: string;
  created_at: string;
  kept_separate_from: string[];
  superseded_by_document_id: string | null;
  document_versions: VersionRow[];
}

const DOCUMENT_WITH_VERSIONS_COLUMNS =
  "id, title, created_at, kept_separate_from, superseded_by_document_id, " +
  "document_versions (id, version_number, status, failure_code, progress_percent, mime_type, " +
  "page_count, trust_report, change_summary, is_active, created_at, minhash_signature)";

/** Database functions raise business rules as SQLSTATE P0001 with an API error code as message. */
export function toAppErrorFromDatabase(error: PostgrestError): AppError {
  if (error.code === BUSINESS_RULE_SQLSTATE && isErrorCode(error.message)) {
    const existingDocumentId =
      error.message === "DUPLICATE_DOCUMENT" && error.details ? error.details : undefined;
    return new AppError(error.message, { existingDocumentId });
  }
  return new AppError("INTERNAL_ERROR", { internalDetail: `${error.code}: ${error.message}` });
}

export async function registerDocumentUpload(
  db: SupabaseClient,
  input: UploadRegistrationInput,
): Promise<UploadRegistration> {
  const { data: rows, error } = await db.rpc("register_document_upload", {
    p_title: input.title,
    p_sha256: input.sha256,
    p_mime_type: input.mimeType,
    p_byte_size: input.byteSize,
    p_file_extension: input.fileExtension,
    p_replace_document_id: input.replaceDocumentId ?? null,
  });
  if (error) throw toAppErrorFromDatabase(error);
  const [registration] = rows as {
    document_id: string;
    version_id: string;
    version_number: number;
    storage_path: string;
  }[];
  if (!registration)
    throw new AppError("INTERNAL_ERROR", { internalDetail: "no registration row" });
  return {
    documentId: registration.document_id,
    versionId: registration.version_id,
    versionNumber: registration.version_number,
    storagePath: registration.storage_path,
  };
}

export async function storeDocumentFile(
  db: SupabaseClient,
  storagePath: string,
  fileBuffer: Buffer,
  mimeType: SupportedMimeType,
): Promise<void> {
  const { error } = await db.storage
    .from(DOCUMENTS_BUCKET)
    .upload(storagePath, fileBuffer, { contentType: mimeType, upsert: false });
  if (error) throw new AppError("INTERNAL_ERROR", { internalDetail: `storage: ${error.message}` });
}

/** False when a newer upload of the same document cancelled this one in the meantime. */
export async function markDocumentUploadComplete(
  db: SupabaseClient,
  versionId: string,
): Promise<boolean> {
  const { data: isReleased, error } = await db.rpc("mark_document_upload_complete", {
    p_version_id: versionId,
  });
  if (error) throw toAppErrorFromDatabase(error);
  return isReleased === true;
}

export async function removeDocumentFile(db: SupabaseClient, storagePath: string): Promise<void> {
  const { error } = await db.storage.from(DOCUMENTS_BUCKET).remove([storagePath]);
  if (error) throw new AppError("INTERNAL_ERROR", { internalDetail: `storage: ${error.message}` });
}

export async function cancelDocumentUpload(db: SupabaseClient, versionId: string): Promise<void> {
  const { error } = await db.rpc("cancel_document_upload", { p_version_id: versionId });
  if (error) throw toAppErrorFromDatabase(error);
}

export async function listDocumentRows(db: SupabaseClient): Promise<DocumentRow[]> {
  const { data: rows, error } = await db
    .from("documents")
    .select(DOCUMENT_WITH_VERSIONS_COLUMNS)
    .order("created_at", { ascending: false });
  if (error) throw toAppErrorFromDatabase(error);
  return rows as unknown as DocumentRow[];
}

export async function findDocumentRow(
  db: SupabaseClient,
  documentId: string,
): Promise<DocumentRow | null> {
  const { data: row, error } = await db
    .from("documents")
    .select(DOCUMENT_WITH_VERSIONS_COLUMNS)
    .eq("id", documentId)
    .maybeSingle();
  if (error) throw toAppErrorFromDatabase(error);
  return row as unknown as DocumentRow | null;
}

export interface VersionRef {
  versionId: string;
  storagePath: string;
}

export async function listVersionRefs(
  db: SupabaseClient,
  documentId: string,
): Promise<VersionRef[]> {
  const { data, error } = await db
    .from("document_versions")
    .select("id, storage_path")
    .eq("document_id", documentId);
  if (error) throw toAppErrorFromDatabase(error);
  return (data ?? []).map((row) => ({ versionId: row.id, storagePath: row.storage_path }));
}

const STORAGE_PAGE_SIZE = 100;

/** Every file under a folder, found by listing rather than from version rows, so strays are seen too. */
export async function listStoredFilesUnder(db: SupabaseClient, folder: string): Promise<string[]> {
  const files: string[] = [];
  for (let offset = 0; ; offset += STORAGE_PAGE_SIZE) {
    const { data, error } = await db.storage
      .from(DOCUMENTS_BUCKET)
      .list(folder, { limit: STORAGE_PAGE_SIZE, offset });
    if (error)
      throw new AppError("INTERNAL_ERROR", { internalDetail: `storage: ${error.message}` });
    for (const entry of data ?? []) {
      const entryPath = `${folder}/${entry.name}`;
      if (entry.id) files.push(entryPath);
      else files.push(...(await listStoredFilesUnder(db, entryPath)));
    }
    if ((data?.length ?? 0) < STORAGE_PAGE_SIZE) return files;
  }
}

/** The folders that hold a document's files; each version's file lives beside the others of its document. */
export function storageFoldersOf(versions: VersionRef[]): string[] {
  const folders = versions.map((version) =>
    version.storagePath.slice(0, version.storagePath.lastIndexOf("/")),
  );
  return [...new Set(folders)];
}

export async function listStoredFilesUnderAll(
  db: SupabaseClient,
  folders: string[],
): Promise<string[]> {
  const files: string[] = [];
  for (const folder of folders) files.push(...(await listStoredFilesUnder(db, folder)));
  return files;
}

/** Answers that cite the document; what the deletion has to redact. */
export async function countCitingAnswers(db: SupabaseClient, documentId: string): Promise<number> {
  const { count, error } = await db
    .from("messages")
    .select("*", { count: "exact", head: true })
    .contains("cited_document_ids", [documentId]);
  if (error) throw toAppErrorFromDatabase(error);
  return count ?? 0;
}

/**
 * Everything the deletion must have removed. Ingestion jobs are not counted: the signed-in role cannot read
 * that table, and each job is deleted with its version, which the version count already covers.
 */
export async function countDocumentReferences(
  db: SupabaseClient,
  documentId: string,
  versions: VersionRef[],
): Promise<DeletionCounts> {
  return {
    ...NOTHING_REMAINING,
    documents: await countRowsWhere(db, "documents", "id", [documentId]),
    versions: await countRowsWhere(db, "document_versions", "document_id", [documentId]),
    chunks: await countRowsWhere(db, "chunks", "document_id", [documentId]),
    citingAnswers: await countCitingAnswers(db, documentId),
    storedFiles: (await listStoredFilesUnderAll(db, storageFoldersOf(versions))).length,
  };
}

/** Replaces the answers that cited the document; the function checks the caller owns them. */
export async function redactAnswersCitingDocument(
  db: SupabaseClient,
  documentId: string,
): Promise<void> {
  const { error } = await db.rpc("redact_answers_citing_document", { p_document_id: documentId });
  if (error) throw toAppErrorFromDatabase(error);
}

/** Removed in batches, so one very large account cannot make every attempt fail on request size. */
const STORAGE_REMOVE_BATCH_SIZE = 100;

export async function removeDocumentFiles(
  db: SupabaseClient,
  storagePaths: string[],
): Promise<void> {
  for (let start = 0; start < storagePaths.length; start += STORAGE_REMOVE_BATCH_SIZE) {
    const batch = storagePaths.slice(start, start + STORAGE_REMOVE_BATCH_SIZE);
    const { error } = await db.storage.from(DOCUMENTS_BUCKET).remove(batch);
    if (error)
      throw new AppError("INTERNAL_ERROR", { internalDetail: `storage: ${error.message}` });
  }
}

/**
 * The signed-in role may not delete table rows directly; the function checks ownership itself.
 * Versions and chunks go with the document through the foreign-key cascade.
 */
export async function deleteDocumentRow(db: SupabaseClient, documentId: string): Promise<void> {
  const { error } = await db.rpc("delete_owned_document", { p_document_id: documentId });
  if (error) throw toAppErrorFromDatabase(error);
}

interface StoredVersion {
  storagePath: string;
  mimeType: SupportedMimeType;
}

/** The active version by default, or the version with the given number. Row-level security scopes it to the caller. */
export async function findStoredVersion(
  db: SupabaseClient,
  documentId: string,
  versionNumber: number | undefined,
): Promise<StoredVersion | null> {
  const base = db
    .from("document_versions")
    .select("storage_path, mime_type")
    .eq("document_id", documentId);
  const { data, error } = await (
    versionNumber === undefined
      ? base.eq("is_active", true)
      : base.eq("version_number", versionNumber)
  ).maybeSingle();
  if (error) throw toAppErrorFromDatabase(error);
  return data
    ? { storagePath: data.storage_path, mimeType: data.mime_type as SupportedMimeType }
    : null;
}
