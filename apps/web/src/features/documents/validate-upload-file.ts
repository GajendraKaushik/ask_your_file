import {
  DOCX_MIME_TYPE,
  MAX_UPLOAD_BYTES,
  type ErrorCode,
  type SupportedMimeType,
} from "@cwyd/shared";

const TYPE_BY_EXTENSION: Record<string, SupportedMimeType> = {
  ".pdf": "application/pdf",
  ".docx": DOCX_MIME_TYPE,
  ".txt": "text/plain",
  ".md": "text/markdown",
  ".markdown": "text/markdown",
};

/**
 * Checks what the browser can know before uploading. The server checks the file's content as well,
 * so this only saves a round trip; it is never the only check.
 */
export function findUploadProblem(file: { name: string; size: number }): ErrorCode | null {
  if (file.size === 0) return "EMPTY_FILE";
  if (file.size > MAX_UPLOAD_BYTES) return "FILE_TOO_LARGE";
  return isSupportedName(file.name) ? null : "UNSUPPORTED_FILE_TYPE";
}

function isSupportedName(name: string): boolean {
  const dot = name.lastIndexOf(".");
  if (dot < 0) return false;
  return name.slice(dot).toLowerCase() in TYPE_BY_EXTENSION;
}
