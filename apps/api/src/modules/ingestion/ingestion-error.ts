import type { ErrorCode } from "@cwyd/shared";

/**
 * A failure while ingesting one document. Permanent failures (a corrupt or scanned PDF) are
 * shown to the user and never retried; transient ones (storage hiccups) are retried.
 */
export class IngestionError extends Error {
  constructor(
    readonly code: ErrorCode,
    readonly isPermanent: boolean,
    options: { cause?: unknown; internalDetail?: string } = {},
  ) {
    super(options.internalDetail ?? code, { cause: options.cause });
    this.name = "IngestionError";
  }
}
