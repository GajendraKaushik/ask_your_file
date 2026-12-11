"use client";

import type { HighlightBox } from "@cwyd/shared";
import { useEffect, useRef, useState } from "react";
import { Document, Page, pdfjs } from "react-pdf";
import { Button } from "../../components/ui/Button";
import { pagesWithOtherBoxes, toHighlightStyle } from "./project-highlight-boxes";

/** The whole file is fetched once, so the signed link is not needed again after the document has opened. */
const DOWNLOAD_WHOLE_FILE = { disableRange: true, disableStream: true };

pdfjs.GlobalWorkerOptions.workerSrc = new URL(
  "pdfjs-dist/build/pdf.worker.min.mjs",
  import.meta.url,
).toString();

interface PdfSourceViewerProps {
  url: string;
  highlightBoxes: HighlightBox[];
  initialPage: number;
  onLoadFailed: () => void;
}

/** Shows one page at a time, so a long document costs no more than a short one. */
export function PdfSourceViewer({
  url,
  highlightBoxes,
  initialPage,
  onLoadFailed,
}: PdfSourceViewerProps) {
  const [pageNumber, setPageNumber] = useState(initialPage);
  const [pageCount, setPageCount] = useState<number | null>(null);
  const [width, setWidth] = useState(0);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const observer = new ResizeObserver(([entry]) =>
      setWidth(Math.floor(entry?.contentRect.width ?? 0)),
    );
    observer.observe(container);
    return () => observer.disconnect();
  }, []);

  const boxesOnPage = highlightBoxes.filter((box) => box.pageNumber === pageNumber);
  const otherPages = pagesWithOtherBoxes(highlightBoxes, pageNumber);
  const isLastPage = pageCount !== null && pageNumber >= pageCount;

  return (
    <div ref={containerRef} className="flex flex-col gap-3">
      <Document
        file={url}
        options={DOWNLOAD_WHOLE_FILE}
        onLoadSuccess={({ numPages }) => setPageCount(numPages)}
        onLoadError={onLoadFailed}
        onSourceError={onLoadFailed}
        loading={
          <p role="status" className="text-sm text-slate-600">
            Loading the document…
          </p>
        }
      >
        {width > 0 && (
          <div className="relative mx-auto" style={{ width }}>
            <Page
              pageNumber={pageNumber}
              width={width}
              renderTextLayer={false}
              renderAnnotationLayer={false}
              loading={<p className="text-sm text-slate-600">Loading page {pageNumber}…</p>}
            />
            {boxesOnPage.map((box, index) => (
              <div
                key={index}
                data-testid="highlight-box"
                className="pointer-events-none absolute rounded-sm bg-amber-300/40 ring-1 ring-amber-500/70"
                style={toHighlightStyle(box)}
              />
            ))}
          </div>
        )}
      </Document>
      <nav aria-label="Pages" className="flex flex-wrap items-center justify-between gap-2 text-sm">
        <Button
          variant="secondary"
          onClick={() => setPageNumber((page) => page - 1)}
          disabled={pageNumber <= 1}
        >
          Previous
        </Button>
        <span aria-live="polite">
          Page {pageNumber}
          {pageCount !== null && ` of ${pageCount}`}
        </span>
        <Button
          variant="secondary"
          onClick={() => setPageNumber((page) => page + 1)}
          disabled={isLastPage}
        >
          Next
        </Button>
      </nav>
      {otherPages.length > 0 && (
        <p className="text-sm text-slate-700">
          The quote continues on{" "}
          {otherPages.map((page, index) => (
            <span key={page}>
              {index > 0 && ", "}
              <button
                type="button"
                onClick={() => setPageNumber(page)}
                className="font-medium text-brand-700 underline"
              >
                page {page}
              </button>
            </span>
          ))}
          .
        </p>
      )}
    </div>
  );
}
