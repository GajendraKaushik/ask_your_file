import { AppError } from "../../core/errors/app-error.js";

/** Used when no provider sends a retry-after hint of its own. */
export const DEFAULT_RETRY_AFTER_SECONDS = 60;

/** Every provider failed or is rate-limited; the client should wait before trying again. */
export class AiBusyError extends AppError {
  constructor(
    readonly retryAfterSeconds: number,
    internalDetail?: string,
  ) {
    super("AI_BUSY", { internalDetail });
    this.name = "AiBusyError";
  }
}
