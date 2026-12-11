import {
  documentVersionSchema,
  isErrorCode,
  type DocumentSummary,
  type DocumentVersion,
} from "@cwyd/shared";
import type { DocumentRow, VersionRow } from "./documents.repository.js";

/** Failure codes are stored as text; anything unexpected is shown as a generic failure. */
function toKnownFailureCode(failureCode: string | null): DocumentVersion["failureCode"] {
  if (failureCode === null) return null;
  return isErrorCode(failureCode) ? failureCode : "INGESTION_FAILED";
}

function toDocumentVersion(row: VersionRow): DocumentVersion {
  return documentVersionSchema.parse({
    id: row.id,
    versionNumber: row.version_number,
    status: row.status,
    failureCode: toKnownFailureCode(row.failure_code),
    progressPercent: row.progress_percent,
    mimeType: row.mime_type,
    pageCount: row.page_count,
    trustReport: row.trust_report,
    changeSummary: row.change_summary,
    createdAt: row.created_at,
  });
}

/** The summary without version links, which need every document of the user (see documents.service). */
export type DocumentSummaryBase = Omit<
  DocumentSummary,
  "likelyPreviousDocument" | "replacedDocument"
>;

/** Defensive: returns null for a document without versions, which registration never creates. */
export function toDocumentSummary(row: DocumentRow): DocumentSummaryBase | null {
  const versionsNewestFirst = [...row.document_versions].sort(
    (left, right) => right.version_number - left.version_number,
  );
  const latestVersion = versionsNewestFirst[0];
  if (!latestVersion) return null;
  const activeVersion = versionsNewestFirst.find((version) => version.is_active);
  return {
    id: row.id,
    title: row.title,
    createdAt: row.created_at,
    activeVersion: activeVersion ? toDocumentVersion(activeVersion) : null,
    latestVersion: toDocumentVersion(latestVersion),
  };
}
