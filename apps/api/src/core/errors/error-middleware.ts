import type { ApiError } from "@cwyd/shared";
import type { ErrorRequestHandler } from "express";
import { ZodError } from "zod";
import { AppError } from "./app-error.js";

interface HttpClientError {
  status: number;
  type?: string;
}

/** Errors from body-parser, the router and similar libraries carry a 4xx `status`. */
function isHttpClientError(error: unknown): error is HttpClientError {
  if (typeof error !== "object" || error === null || !("status" in error)) return false;
  const { status } = error;
  return typeof status === "number" && status >= 400 && status < 500;
}

/** Converts anything thrown by a route into an AppError with a stable code. */
function toAppError(error: unknown): AppError {
  if (error instanceof AppError) return error;
  if (error instanceof ZodError) {
    return new AppError("VALIDATION_FAILED", { internalDetail: error.message, cause: error });
  }
  if (isHttpClientError(error)) {
    const code = error.status === 413 ? "PAYLOAD_TOO_LARGE" : "VALIDATION_FAILED";
    return new AppError(code, { internalDetail: error.type ?? `status ${error.status}` });
  }
  return new AppError("INTERNAL_ERROR", { cause: error });
}

/**
 * The only place errors become HTTP responses. Never sends stack traces or internal detail.
 * Logs through `request.log`, so pino-http must be mounted before any route.
 */
export function createErrorMiddleware(): ErrorRequestHandler {
  return (error, request, response, _next) => {
    const appError = toAppError(error);
    if (appError.httpStatus >= 500) {
      request.log.error({ code: appError.code, err: error }, "request failed");
    } else {
      // Client errors are logged without the raw error: body-parser errors carry the request body.
      request.log.warn(
        { code: appError.code, detail: appError.internalDetail },
        "request rejected",
      );
    }

    // A response that already started streaming can't carry a JSON error; cut the connection so
    // the client sees a failure instead of a seemingly complete response.
    if (response.headersSent) {
      response.destroy();
      return;
    }
    const body: ApiError = {
      code: appError.code,
      message: appError.userMessage,
      requestId: request.requestId,
      ...(appError.existingDocumentId && { existingDocumentId: appError.existingDocumentId }),
    };
    response.status(appError.httpStatus).json(body);
  };
}
