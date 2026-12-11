"use client";

import type { VerifiedClaim } from "@cwyd/shared";
import dynamic from "next/dynamic";
import { useRef, useState } from "react";
import { Button } from "../../components/ui/Button";
import { useModalFocus } from "../../components/ui/use-modal-focus";
import { PreviewUnavailableNote } from "./PreviewUnavailableNote";
import { useSourceFile } from "./use-source-file";

/** The PDF library reads browser-only objects when it loads, so it is loaded in the browser only. */
const PdfSourceViewer = dynamic(
  () => import("./PdfSourceViewer").then((module) => module.PdfSourceViewer),
  { ssr: false, loading: () => <p className="text-sm text-slate-500">Loading the document…</p> },
);

interface SourceDrawerProps {
  claim: VerifiedClaim;
  onClose: () => void;
}

/**
 * Shows the verified passage at once, and below it the cited page of the document when the file can be
 * drawn. A problem loading the file never hides the passage.
 */
export function SourceDrawer({ claim, onClose }: SourceDrawerProps) {
  const { file, error, reload } = useSourceFile(claim.documentId, claim.versionNumber);
  const [loadFailed, setLoadFailed] = useState(false);
  const dialogRef = useRef<HTMLElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  useModalFocus(dialogRef, { initialFocus: closeRef, canEscape: true, onEscape: onClose });

  const isPdf = file?.mimeType === "application/pdf";

  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center bg-slate-900/40 md:items-stretch md:justify-end">
      <aside
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="source-title"
        className="flex max-h-[90vh] w-full flex-col gap-3 overflow-y-auto rounded-t-xl bg-white p-4 shadow-xl md:h-full md:max-h-none md:w-[32rem] md:rounded-none"
      >
        <div className="flex items-start justify-between gap-3">
          <h2
            id="source-title"
            className="min-w-0 break-words text-base font-semibold text-slate-900"
          >
            {claim.documentTitle} · version {claim.versionNumber} · page {claim.pageNumber}
          </h2>
          <Button
            ref={closeRef}
            variant="ghost"
            onClick={onClose}
            aria-label="Close source"
            className="px-2"
          >
            ✕
          </Button>
        </div>
        <blockquote className="rounded-lg border-l-4 border-amber-400 bg-amber-50 px-3 py-2 text-sm whitespace-pre-wrap text-slate-900">
          {claim.quote}
        </blockquote>
        {error && (
          <p
            role="alert"
            className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800"
          >
            {error}
          </p>
        )}
        {!file && !error && (
          <p role="status" className="text-sm text-slate-600">
            Opening the page…
          </p>
        )}
        {file && isPdf && !loadFailed && (
          <PdfSourceViewer
            url={file.url}
            highlightBoxes={claim.highlightBoxes}
            initialPage={claim.pageNumber}
            onLoadFailed={() => setLoadFailed(true)}
          />
        )}
        {file && isPdf && loadFailed && (
          <div className="flex flex-col items-start gap-2 text-sm">
            <p role="alert" className="text-red-800">
              The document could not be opened. The link may have expired.
            </p>
            <Button
              variant="secondary"
              onClick={() => {
                setLoadFailed(false);
                reload();
              }}
            >
              Try again
            </Button>
          </div>
        )}
        {file && !isPdf && <PreviewUnavailableNote />}
      </aside>
    </div>
  );
}
