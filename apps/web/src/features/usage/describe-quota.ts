import type { UsageQuota } from "@cwyd/shared";

/** The header line shown to the user, e.g. "Questions today 3 of 50 · Uploads 1 of 10". */
export function describeQuota(quota: UsageQuota): string {
  return `Questions today ${quota.questionsUsed} of ${quota.questionsLimit} · Uploads ${quota.uploadsUsed} of ${quota.uploadsLimit}`;
}
