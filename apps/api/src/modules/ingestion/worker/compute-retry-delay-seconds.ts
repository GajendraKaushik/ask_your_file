/** Attempts per job, the first included. */
export const MAX_INGESTION_ATTEMPTS = 3;
const FIRST_RETRY_DELAY_SECONDS = 15;
const BACKOFF_FACTOR = 4;

/** 15 s, then 60 s; null once the job has used all its attempts. */
export function computeRetryDelaySeconds(attemptsSoFar: number): number | null {
  if (attemptsSoFar >= MAX_INGESTION_ATTEMPTS) return null;
  return FIRST_RETRY_DELAY_SECONDS * BACKOFF_FACTOR ** (attemptsSoFar - 1);
}
