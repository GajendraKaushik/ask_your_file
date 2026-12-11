"use client";

import type { DocumentSummary } from "@cwyd/shared";
import { useRef } from "react";
import { Button } from "../../components/ui/Button";
import { describeFailure } from "./document-status";
import { StatusBadge } from "./StatusBadge";
import { TrustCard } from "./TrustCard";

interface DocumentDrawerProps {
  document: DocumentSummary;
  isBusy: boolean;
  onClose: () => void;
  onReplace: (file: File) => void;
  onDelete: () => void;
}

/** Details for one document: its state, the safety scan, and the actions that change it. */
export function DocumentDrawer({
  document,
  isBusy,
  onClose,
  onReplace,
  onDelete,
}: DocumentDrawerProps) {
  const replaceInputRef = useRef<HTMLInputElement>(null);
  const version = document.latestVersion;
  const isFailed = version.status === "failed";
  const canReplace = version.status === "ready" || isFailed;

  return (
    <aside
      aria-labelledby="drawer-title"
      className="flex flex-col gap-4 rounded-lg border border-slate-200 bg-white p-4"
    >
      <div className="flex items-start justify-between gap-3">
        <h2
          id="drawer-title"
          className="min-w-0 break-words text-base font-semibold text-slate-900"
        >
          {document.title}
        </h2>
        <Button variant="ghost" onClick={onClose} aria-label="Close details" className="px-2">
          ✕
        </Button>
      </div>
      <dl className="grid grid-cols-2 gap-2 text-sm">
        <dt className="text-slate-500">Status</dt>
        <dd>
          <StatusBadge version={version} />
        </dd>
        <dt className="text-slate-500">Version</dt>
        <dd>{version.versionNumber}</dd>
        {version.pageCount !== null && (
          <>
            <dt className="text-slate-500">Pages</dt>
            <dd>{version.pageCount}</dd>
          </>
        )}
      </dl>
      {isFailed && (
        <p
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800"
        >
          {describeFailure(version)}
        </p>
      )}
      {version.trustReport && <TrustCard report={version.trustReport} />}
      <div className="flex flex-wrap gap-2">
        {canReplace && (
          <>
            <input
              ref={replaceInputRef}
              type="file"
              className="sr-only"
              aria-label={`Replace ${document.title} with a new version`}
              accept=".pdf,.docx,.txt,.md,.markdown"
              onChange={(event) => {
                const file = event.target.files?.item(0);
                event.target.value = "";
                if (file) onReplace(file);
              }}
            />
            <Button
              variant="secondary"
              disabled={isBusy}
              onClick={() => replaceInputRef.current?.click()}
            >
              Replace with new version
            </Button>
          </>
        )}
        <Button variant="secondary" className="text-red-700" disabled={isBusy} onClick={onDelete}>
          Delete
        </Button>
      </div>
    </aside>
  );
}
