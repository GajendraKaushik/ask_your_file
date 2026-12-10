import type { ApiError } from "@cwyd/shared";
import type { ErrorRequestHandler } from "express";
import type { Logger } from "pino";
import { ZodError } from "zod";
import { AppError } from "./app-error.js";

const BODY_PARSER_CLIENT_ERROR_TYPES = new Set([
  "entity.parse.failed",
  "entity.too.large",
  "encoding.unsupported",
  "charset.unsupported",
]);

function hasBodyParserType(error: unknown): error is { type: string } {
  return typeof error === "object" && error !== null && "type" in error;
}

/** Converts anything thrown by a route into an AppError with a stable code. */
function toAppError(error: unknown): AppError {
  if (error instanceof AppError) return error;
  if (error instanceof ZodError) {
    return new AppError("VALIDATION_FAILED", { internalDetail: error.message, cause: error });
  }
  if (hasBodyParserType(error) && BODY_PARSER_CLIENT_ERROR_TYPES.has(error.type)) {
    return new AppError("VALIDATION_FAILED", { internalDetail: error.type, cause: error });
  }
  return new AppError("INTERNAL_ERROR", { cause: error });
}

/** The only place errors become HTTP responses. Never sends stack traces or internal detail. */
export function createErrorMiddleware(logger: Logger): ErrorRequestHandler {
  return (error, request, response, _next) => {
    const appError = toAppError(error);
    if (appError.httpStatus >= 500) {
      logger.error({ requestId: request.requestId, code: appError.code, err: error }, "request failed");
    } else {
      // Client errors are logged without the raw error: body-parser errors carry the request body.
      logger.warn(
        { requestId: request.requestId, code: appError.code, detail: appError.internalDetail },
        "request rejected",
      );
    }

    if (response.headersSent) {
      response.end();
      return;
    }
    const body: ApiError = {
      code: appError.code,
      message: appError.userMessage,
      requestId: request.requestId,
    };
    response.status(appError.httpStatus).json(body);
  };
}
