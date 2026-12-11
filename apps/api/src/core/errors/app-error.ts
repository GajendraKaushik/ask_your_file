import { ERROR_MESSAGES, type ErrorCode } from "@cwyd/shared";

const HTTP_STATUS_BY_ERROR_CODE: Record<ErrorCode, number> = {
  UNAUTHENTICATED: 401,
  VALIDATION_FAILED: 400,
  PAYLOAD_TOO_LARGE: 413,
  ROUTE_NOT_FOUND: 404,
  DOCUMENT_NOT_FOUND: 404,
  DOCUMENT_NOT_REPLACEABLE: 409,
  CHAT_NOT_FOUND: 404,
  FILE_REQUIRED: 400,
  EMPTY_FILE: 400,
  FILE_TOO_LARGE: 413,
  UNSUPPORTED_FILE_TYPE: 415,
  DUPLICATE_DOCUMENT: 409,
  DOCUMENT_LIMIT_REACHED: 409,
  STORAGE_LIMIT_REACHED: 409,
  QUOTA_EXCEEDED: 429,
  RATE_LIMITED: 429,
  SIGNUPS_PAUSED: 503,
  PDF_PASSWORD_PROTECTED: 422,
  PDF_UNREADABLE: 422,
  DOCX_UNREADABLE: 422,
  DOCX_TOO_LARGE: 422,
  PDF_NO_TEXT_LAYER: 422,
  PDF_TOO_MANY_PAGES: 422,
  DOCUMENT_HAS_NO_TEXT: 422,
  INGESTION_FAILED: 500,
  EMBEDDING_MODEL_UNAVAILABLE: 503,
  NO_READY_DOCUMENTS: 409,
  AI_BUSY: 503,
  LLM_NOT_CONFIGURED: 503,
  INTERNAL_ERROR: 500,
};

interface AppErrorOptions {
  /** Detail for logs only; never sent to the client. */
  internalDetail?: string;
  /** Id of the document an upload duplicates; safe to send because it is the caller's own. */
  existingDocumentId?: string;
  cause?: unknown;
}

export class AppError extends Error {
  readonly httpStatus: number;
  readonly userMessage: string;
  readonly internalDetail: string | undefined;
  readonly existingDocumentId: string | undefined;

  constructor(
    readonly code: ErrorCode,
    options: AppErrorOptions = {},
  ) {
    super(options.internalDetail ?? code, { cause: options.cause });
    this.name = "AppError";
    this.httpStatus = HTTP_STATUS_BY_ERROR_CODE[code];
    this.userMessage = ERROR_MESSAGES[code];
    this.internalDetail = options.internalDetail;
    this.existingDocumentId = options.existingDocumentId;
  }
}
