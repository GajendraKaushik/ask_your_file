/**
 * Raised when this worker no longer holds the job: another attempt took it over, or the version
 * was cancelled. The database refused the write, so the worker must stop without recording a
 * failure or touching the chunks, which now belong to whoever holds the claim.
 */
export class ClaimLostError extends Error {
  constructor() {
    super("the ingestion job is no longer claimed by this worker");
    this.name = "ClaimLostError";
  }
}
