import type { DeletionCounts } from "./deletion-counts.js";

/** A transient storage or network fault clears within a few tries; more would only repeat a lasting one. */
export const MAX_DELETION_ATTEMPTS = 3;

interface DeletionOutcome {
  attempts: number;
  remaining: DeletionCounts;
}

export const NOTHING_REMAINING: DeletionCounts = {
  documents: 0,
  versions: 0,
  chunks: 0,
  ingestionJobs: 0,
  chats: 0,
  citingAnswers: 0,
  storedFiles: 0,
  authAccounts: 0,
};

export function countRemainingTotal(counts: DeletionCounts): number {
  return Object.values(counts).reduce((total, count) => total + count, 0);
}

/**
 * Runs the cleanup, counts what is still there, and repeats while anything is left. An attempt that
 * throws is not reported on its own: the count decides, so the outcome states what remains rather
 * than what was tried.
 */
export async function runDeletionAttempts(
  attempt: () => Promise<void>,
  countRemaining: () => Promise<DeletionCounts>,
): Promise<DeletionOutcome> {
  for (let attempts = 1; ; attempts += 1) {
    await attempt().catch(() => undefined);
    const remaining = await countRemaining();
    if (countRemainingTotal(remaining) === 0 || attempts >= MAX_DELETION_ATTEMPTS) {
      return { attempts, remaining };
    }
  }
}
