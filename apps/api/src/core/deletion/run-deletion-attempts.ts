import type { DeletionCounts } from "./deletion-counts.js";

/** A transient storage or network fault clears within a few tries; more would only repeat a lasting one. */
export const MAX_DELETION_ATTEMPTS = 3;

interface DeletionOutcome {
  attempts: number;
  remaining: DeletionCounts;
}

export function countRemainingTotal(counts: DeletionCounts): number {
  return Object.values(counts).reduce((total, count) => total + count, 0);
}

/**
 * Runs the cleanup, counts what is still there, and repeats while anything is left. A failed attempt is
 * handed to `onAttemptFailed` for the log but does not decide the outcome: the count does, so the result
 * states what remains rather than what was tried.
 */
export async function runDeletionAttempts(
  attempt: () => Promise<void>,
  countRemaining: () => Promise<DeletionCounts>,
  onAttemptFailed: (error: unknown) => void,
): Promise<DeletionOutcome> {
  for (let attempts = 1; ; attempts += 1) {
    await attempt().catch(onAttemptFailed);
    const remaining = await countRemaining();
    if (countRemainingTotal(remaining) === 0 || attempts >= MAX_DELETION_ATTEMPTS) {
      return { attempts, remaining };
    }
  }
}
