import { AppError } from "../../core/errors/app-error.js";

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
