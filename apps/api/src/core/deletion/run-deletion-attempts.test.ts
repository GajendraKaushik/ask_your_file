import { describe, expect, it, vi } from "vitest";
import { NOTHING_REMAINING } from "./deletion-counts.js";
import {
  MAX_DELETION_ATTEMPTS,
  countRemainingTotal,
  runDeletionAttempts,
} from "./run-deletion-attempts.js";

const LEFT_OVER = { ...NOTHING_REMAINING, storedFiles: 2 };

describe("runDeletionAttempts", () => {
  it("stops after one attempt when nothing remains", async () => {
    const attempt = vi.fn(async () => undefined);
    const outcome = await runDeletionAttempts(attempt, async () => NOTHING_REMAINING, vi.fn());
    expect(outcome).toEqual({ attempts: 1, remaining: NOTHING_REMAINING });
    expect(attempt).toHaveBeenCalledTimes(1);
  });

  it("retries until nothing remains and reports the attempt that cleared it", async () => {
    const counts = vi
      .fn()
      .mockResolvedValueOnce(LEFT_OVER)
      .mockResolvedValueOnce(NOTHING_REMAINING);
    const outcome = await runDeletionAttempts(async () => undefined, counts, vi.fn());
    expect(outcome).toEqual({ attempts: 2, remaining: NOTHING_REMAINING });
  });

  it("gives up after the limit and reports what is still left, not a success", async () => {
    const attempt = vi.fn(async () => undefined);
    const outcome = await runDeletionAttempts(attempt, async () => LEFT_OVER, vi.fn());
    expect(outcome).toEqual({ attempts: MAX_DELETION_ATTEMPTS, remaining: LEFT_OVER });
    expect(attempt).toHaveBeenCalledTimes(MAX_DELETION_ATTEMPTS);
  });

  it("lets the count decide when an attempt throws, so a failure is never reported as success", async () => {
    const onAttemptFailed = vi.fn();
    const failure = new Error("storage unavailable");
    const outcome = await runDeletionAttempts(
      async () => {
        throw failure;
      },
      async () => LEFT_OVER,
      onAttemptFailed,
    );
    expect(countRemainingTotal(outcome.remaining)).toBe(2);
    expect(onAttemptFailed).toHaveBeenCalledTimes(MAX_DELETION_ATTEMPTS);
    expect(onAttemptFailed).toHaveBeenCalledWith(failure);
  });
});
