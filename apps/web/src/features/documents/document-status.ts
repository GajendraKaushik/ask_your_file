import { ERROR_MESSAGES, type DocumentSummary, type DocumentVersion } from "@cwyd/shared";

const PROCESSING_STATUSES = new Set<DocumentVersion["status"]>(["queued", "processing"]);

/** Polling continues only while a version is still being processed, so an idle list makes no requests. */
export function isStillProcessing(documents: DocumentSummary[]): boolean {
  return documents.some((document) => PROCESSING_STATUSES.has(document.latestVersion.status));
}

export function describeVersionStatus(version: DocumentVersion): string {
  switch (version.status) {
    case "queued":
      return "Queued";
    case "processing":
      return `Processing ${version.progressPercent}%`;
    case "ready":
      return "Ready";
    case "failed":
      return "Failed";
    case "cancelled":
      return "Cancelled";
    case "superseded":
      return "Replaced";
  }
}

/** The reason a version failed, in the shared wording, with a clear next step when none is known. */
export function describeFailure(version: DocumentVersion): string {
  if (version.failureCode) return ERROR_MESSAGES[version.failureCode];
  return "Processing failed. Delete this document and upload it again.";
}
