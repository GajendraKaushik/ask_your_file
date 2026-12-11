import { deletionVerificationFields } from "./deletion-verification-fields.js";
import { z } from "zod";
import { ERROR_CODES } from "./errors.js";
import { isoTimestampSchema } from "./iso-timestamp-schema.js";

export const DOCUMENTS_BUCKET = "documents";

export const DOCX_MIME_TYPE =
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

export const SUPPORTED_MIME_TYPES = [
  "application/pdf",
  DOCX_MIME_TYPE,
  "text/plain",
  "text/markdown",
] as const;

export type SupportedMimeType = (typeof SUPPORTED_MIME_TYPES)[number];

export const VERSION_STATUSES = [
  "queued",
  "processing",
  "ready",
  "failed",
  "superseded",
  "cancelled",
] as const;

export type VersionStatus = (typeof VERSION_STATUSES)[number];

export const trustReportSchema = z.object({
  hiddenTextCount: z.number().int().nonnegative(),
  hiddenTextPages: z.array(z.number().int().positive()),
  instructionLikeCount: z.number().int().nonnegative(),
  instructionLikePages: z.array(z.number().int().positive()),
  invisibleCharacterCount: z.number().int().nonnegative(),
  scannedPages: z.array(z.number().int().positive()),
  summary: z.string().nullable(),
  suggestedQuestions: z.array(z.string()),
});

export type TrustReport = z.infer<typeof trustReportSchema>;

export const versionChangeSummarySchema = z.object({
  previousVersionNumber: z.number().int().positive(),
  addedSections: z.array(z.string()),
  removedSections: z.array(z.string()),
  changedSections: z.array(z.string()),
});

export type VersionChangeSummary = z.infer<typeof versionChangeSummarySchema>;

export const documentVersionSchema = z.object({
  id: z.uuid(),
  versionNumber: z.number().int().positive(),
  status: z.enum(VERSION_STATUSES),
  failureCode: z.enum(ERROR_CODES).nullable(),
  progressPercent: z.number().int().min(0).max(100),
  mimeType: z.enum(SUPPORTED_MIME_TYPES),
  pageCount: z.number().int().nonnegative().nullable(),
  trustReport: trustReportSchema.nullable(),
  changeSummary: versionChangeSummarySchema.nullable(),
  createdAt: isoTimestampSchema,
});

export type DocumentVersion = z.infer<typeof documentVersionSchema>;

export const documentLinkSchema = z.object({ documentId: z.uuid(), title: z.string() });

export type DocumentLink = z.infer<typeof documentLinkSchema>;

export const documentSummarySchema = z.object({
  id: z.uuid(),
  title: z.string(),
  createdAt: isoTimestampSchema,
  activeVersion: documentVersionSchema.nullable(),
  latestVersion: documentVersionSchema,
  /** An older document this one looks like a new version of, until the user decides. */
  likelyPreviousDocument: documentLinkSchema.nullable(),
  /** The older document this one replaced, if the user chose to replace it. */
  replacedDocument: documentLinkSchema.nullable(),
});

export type DocumentSummary = z.infer<typeof documentSummarySchema>;

export const documentListResponseSchema = z.object({
  documents: z.array(documentSummarySchema),
});

export type DocumentListResponse = z.infer<typeof documentListResponseSchema>;

export const uploadDocumentResponseSchema = z.object({
  documentId: z.uuid(),
  versionId: z.uuid(),
  versionNumber: z.number().int().positive(),
  status: z.enum(VERSION_STATUSES),
  likelyPreviousVersionOf: documentLinkSchema.nullable(),
});

export type UploadDocumentResponse = z.infer<typeof uploadDocumentResponseSchema>;

export const documentFileUrlResponseSchema = z.object({
  url: z.url(),
  mimeType: z.enum(SUPPORTED_MIME_TYPES),
  expiresInSeconds: z.number().int().positive(),
});

export type DocumentFileUrlResponse = z.infer<typeof documentFileUrlResponseSchema>;

export const deletionReceiptSchema = z.object({
  documentId: z.uuid(),
  title: z.string(),
  removedVersionCount: z.number().int().nonnegative(),
  removedChunkCount: z.number().int().nonnegative(),
  redactedMessageCount: z.number().int().nonnegative(),
  ...deletionVerificationFields,
});

export type DeletionReceipt = z.infer<typeof deletionReceiptSchema>;

/** The user's answer to "Is this a new version of X?". */
export const versionDecisionRequestSchema = z.object({ previousDocumentId: z.uuid() });

export type VersionDecisionRequest = z.infer<typeof versionDecisionRequestSchema>;

export const versionChangesResponseSchema = z.object({
  changes: versionChangeSummarySchema.nullable(),
});

export type VersionChangesResponse = z.infer<typeof versionChangesResponseSchema>;
