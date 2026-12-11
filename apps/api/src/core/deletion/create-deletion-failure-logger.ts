import type { Logger } from "pino";
import { AppError } from "../errors/app-error.js";

/** Logs which subject a cleanup attempt failed for and why by code only; messages may carry file names. */
export function createDeletionFailureLogger(
  logger: Logger,
  subject: Record<string, string>,
): (error: unknown) => void {
  return (error) => {
    const errorCode = error instanceof AppError ? error.code : "UNEXPECTED";
    logger.warn({ ...subject, errorCode }, "deletion attempt failed");
  };
}
