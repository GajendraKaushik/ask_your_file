"use client";

import type { DocumentLink, DocumentSummary } from "@cwyd/shared";
import { useRef } from "react";
import { Button } from "../../components/ui/Button";
import { describeFailure } from "./document-status";
import { StatusBadge } from "./StatusBadge";
import { TrustCard } from "./TrustCard";
import { VersionChangesPanel } from "./VersionChangesPanel";
import { VersionPrompt } from "./VersionPrompt";

interface DocumentDrawerProps {
  document: DocumentSummary;
  isBusy: boolean;
  onClose: () => void;
  onReplace: (file: File) => void;
  onDelete: () => void;
  onReplacePrevious: (previous: DocumentLink) => void;
  onKeepBoth: (previous: DocumentLink) => void;
}

/** Details for one document: its state, the safety scan, and the actions that change it. */
export function DocumentDrawer({
  document,
  isBusy,
  onClose,
  onReplace,
  onDelete,
  onReplacePrevious,
  onKeepBoth,
}: DocumentDrawerProps) {
  const replaceInputRef = useRef<HTMLInputElement>(null);
  const version = document.latestVersion;
  const isFailed = version.status === "failed";
  const isNotSearched = version.status === "ready" && document.activeVersion === null;
  const canReplace = (version.status === "ready" && !isNotSearched) || isFailed;
  const likelyPrevious = document.likelyPreviousDocument;
  const replacedId = document.replacedDocument?.documentId ?? null;
  const showsChanges = replacedId !== null || version.versionNumber > 1;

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
      {isNotSearched && (
        <p role="status" className="text-sm text-slate-600">
          This document is not searched, because a newer document replaced it.
        </p>
      )}
      {likelyPrevious && (
        <VersionPrompt
          previous={likelyPrevious}
          isBusy={isBusy}
          onReplace={() => onReplacePrevious(likelyPrevious)}
          onKeepBoth={() => onKeepBoth(likelyPrevious)}
        />
      )}
      {showsChanges && (
        <VersionChangesPanel
          key={document.id}
          documentId={document.id}
          previousDocumentId={replacedId}
          comparedWithTitle={document.replacedDocument?.title ?? null}
          versionKey={`${version.id}:${replacedId ?? ""}`}
        />
      )}
      {version.trustReport && <TrustCard report={version.trustReport} />}
      <div className="flex flex-wrap gap-2">
        {canReplace && (
          <>
            <input
              ref={replaceInputRef}
              type="file"
              className="sr-only"
              aria-hidden="true"
              tabIndex={-1}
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
