import { z } from "zod";
import { BYTES_PER_MEGABYTE, MAX_PDF_PAGES, MAX_UPLOAD_BYTES } from "./limits.js";

export const ERROR_CODES = [
  "UNAUTHENTICATED",
  "VALIDATION_FAILED",
  "PAYLOAD_TOO_LARGE",
  "ROUTE_NOT_FOUND",
  "DOCUMENT_NOT_FOUND",
  "DOCUMENT_NOT_REPLACEABLE",
  "CHAT_NOT_FOUND",
  "FILE_REQUIRED",
  "EMPTY_FILE",
  "FILE_TOO_LARGE",
  "UNSUPPORTED_FILE_TYPE",
  "DUPLICATE_DOCUMENT",
  "DOCUMENT_LIMIT_REACHED",
  "STORAGE_LIMIT_REACHED",
  "QUOTA_EXCEEDED",
  "RATE_LIMITED",
  "SIGNUPS_PAUSED",
  "PDF_PASSWORD_PROTECTED",
  "PDF_UNREADABLE",
  "DOCX_UNREADABLE",
  "DOCX_TOO_LARGE",
  "PDF_NO_TEXT_LAYER",
  "PDF_TOO_MANY_PAGES",
  "DOCUMENT_HAS_NO_TEXT",
  "INGESTION_FAILED",
  "EMBEDDING_MODEL_UNAVAILABLE",
  "NO_READY_DOCUMENTS",
  "AI_BUSY",
  "LLM_NOT_CONFIGURED",
  "INTERNAL_ERROR",
] as const;

export type ErrorCode = (typeof ERROR_CODES)[number];

export function isErrorCode(value: string): value is ErrorCode {
  return (ERROR_CODES as readonly string[]).includes(value);
}

export const ERROR_MESSAGES: Record<ErrorCode, string> = {
  UNAUTHENTICATED: "Your session has ended. Please sign in again.",
  VALIDATION_FAILED: "Some of the information sent was invalid. Please check it and try again.",
  PAYLOAD_TOO_LARGE: "That request was too large. Shorten it and try again.",
  ROUTE_NOT_FOUND: "That page or action does not exist.",
  DOCUMENT_NOT_FOUND: "We couldn't find that document. It may have been deleted.",
  DOCUMENT_NOT_REPLACEABLE:
    "That document can't be replaced. It may already have been replaced, or it isn't older.",
  CHAT_NOT_FOUND: "We couldn't find that conversation. It may have been deleted.",
  FILE_REQUIRED: "Choose a file to upload.",
  EMPTY_FILE: "This file is empty. Choose a file that has content.",
  FILE_TOO_LARGE: `This file is larger than ${MAX_UPLOAD_BYTES / BYTES_PER_MEGABYTE} MB. Split it or upload a smaller file.`,
  UNSUPPORTED_FILE_TYPE:
    "This file type isn't supported. Upload a PDF, Word (.docx), text or Markdown file.",
  DUPLICATE_DOCUMENT: "You've already uploaded this exact file.",
  DOCUMENT_LIMIT_REACHED:
    "You've reached the maximum number of documents. Delete one to upload another.",
  STORAGE_LIMIT_REACHED: "You've used all your storage space. Delete a document to free some up.",
  QUOTA_EXCEEDED: "You've reached today's limit. It resets at midnight UTC.",
  RATE_LIMITED: "You're sending requests too quickly. Wait a moment and try again.",
  SIGNUPS_PAUSED:
    "New sign-ups are paused for today because of high demand. Please try again tomorrow.",
  PDF_PASSWORD_PROTECTED:
    "This PDF is password-protected. Remove the password and upload it again.",
  PDF_UNREADABLE: "This PDF appears to be damaged and can't be read.",
  DOCX_UNREADABLE:
    "This Word file appears to be damaged or isn't a valid .docx, so it can't be read.",
  DOCX_TOO_LARGE: "This Word file expands to more text than can be read safely.",
  PDF_NO_TEXT_LAYER:
    "This looks like a scanned PDF with no selectable text. Scanned documents aren't supported yet.",
  PDF_TOO_MANY_PAGES: `This PDF has more than ${MAX_PDF_PAGES} pages. Split it into smaller files.`,
  DOCUMENT_HAS_NO_TEXT: "We couldn't find any readable text in this document.",
  INGESTION_FAILED: "Something went wrong while processing this document. Try uploading it again.",
  EMBEDDING_MODEL_UNAVAILABLE:
    "The search model couldn't be loaded, so this document couldn't be processed. Try uploading it again later.",
  NO_READY_DOCUMENTS:
    "Upload a document and wait for it to finish processing before asking questions.",
  AI_BUSY: "The AI service is busy right now. Please try again in a minute.",
  LLM_NOT_CONFIGURED:
    "Answers are unavailable because the server has no language model configured. Ask the administrator to add an AI provider key.",
  INTERNAL_ERROR: "Something went wrong on our side. Please try again.",
};

export const apiErrorSchema = z.object({
  code: z.enum(ERROR_CODES),
  message: z.string(),
  requestId: z.string(),
  /** Set with DUPLICATE_DOCUMENT so the client can link to the document already uploaded. */
  existingDocumentId: z.uuid().optional(),
});

export type ApiError = z.infer<typeof apiErrorSchema>;
