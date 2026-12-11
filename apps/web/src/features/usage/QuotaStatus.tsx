"use client";

import { useEffect, useState } from "react";
import { SessionExpiredError, messageForError } from "../../lib/api/api-error";
import { redirectToSignIn } from "../../lib/api/api-request";
import { describeQuota } from "./describe-quota";
import { getUsageQuota } from "./usage-api";

/** Shows today's limits in the header. Limits reset at midnight UTC, so one load per visit is enough. */
export function QuotaStatus() {
  const [line, setLine] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    getUsageQuota()
      .then((quota) => setLine(describeQuota(quota)))
      .catch((caught: unknown) => {
        if (caught instanceof SessionExpiredError) redirectToSignIn();
        setError(messageForError(caught));
      });
  }, []);

  if (error) return <span className="text-sm text-red-700">Usage unavailable</span>;
  return (
    <span role="status" className="hidden whitespace-nowrap text-sm text-slate-600 md:inline">
      {line ?? "Loading usage…"}
    </span>
  );
}
