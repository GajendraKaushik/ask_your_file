import { IngestionError } from "./ingestion-error.js";

/** Turns a failed database call into a transient ingestion error, so the job is retried. */
export function throwIfDatabaseFailed(error: { message: string } | null, operation: string): void {
  if (error) {
    throw new IngestionError("INGESTION_FAILED", false, {
      internalDetail: `${operation}: ${error.message}`,
    });
  }
}
