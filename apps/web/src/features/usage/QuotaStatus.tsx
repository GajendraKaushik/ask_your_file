"use client";

import { useEffect, useState } from "react";
import { SessionExpiredError, messageForError } from "../../lib/api/api-error";
import { redirectToSignIn } from "../../lib/api/api-request";
import { describeQuota } from "./describe-quota";
import { listenForUsageChanges } from "./usage-events";
import { getUsageQuota } from "./usage-api";

/** Shows today's limits in the header, and reloads them after each question or upload. */
export function QuotaStatus() {
  const [line, setLine] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let isCurrent = true;
    function reload() {
      getUsageQuota()
        .then((quota) => {
          if (!isCurrent) return;
          setLine(describeQuota(quota));
          setError(null);
        })
        .catch((caught: unknown) => {
          if (!isCurrent) return;
          if (caught instanceof SessionExpiredError) redirectToSignIn();
          setError(messageForError(caught));
        });
    }
    reload();
    const stopListening = listenForUsageChanges(reload);
    return () => {
      isCurrent = false;
      stopListening();
    };
  }, []);

  if (error) return <span className="text-sm text-red-700">Usage unavailable</span>;
  return (
    <span role="status" className="hidden whitespace-nowrap text-sm text-slate-600 md:inline">
      {line ?? "Loading usage…"}
    </span>
  );
}
