import { DOCUMENTS_BUCKET, isErrorCode, type SupportedMimeType } from "@cwyd/shared";
import type { PostgrestError, SupabaseClient } from "@supabase/supabase-js";
import { AppError } from "../../core/errors/app-error.js";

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
}

export interface DocumentRow {
  id: string;
  title: string;
  created_at: string;
  document_versions: VersionRow[];
}

const DOCUMENT_WITH_VERSIONS_COLUMNS =
  "id, title, created_at, document_versions (id, version_number, status, failure_code, " +
  "progress_percent, mime_type, page_count, trust_report, change_summary, is_active, created_at)";

/** Database functions raise business rules as SQLSTATE P0001 with an API error code as message. */
function toAppErrorFromDatabase(error: PostgrestError): AppError {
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

export async function listVersionStoragePaths(
  db: SupabaseClient,
  documentId: string,
): Promise<string[]> {
  const { data, error } = await db
    .from("document_versions")
    .select("storage_path")
    .eq("document_id", documentId);
  if (error) throw toAppErrorFromDatabase(error);
  return (data ?? []).map((row) => row.storage_path);
}

export async function removeDocumentFiles(
  db: SupabaseClient,
  storagePaths: string[],
): Promise<void> {
  if (storagePaths.length === 0) return;
  const { error } = await db.storage.from(DOCUMENTS_BUCKET).remove(storagePaths);
  if (error) throw new AppError("INTERNAL_ERROR", { internalDetail: `storage: ${error.message}` });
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
