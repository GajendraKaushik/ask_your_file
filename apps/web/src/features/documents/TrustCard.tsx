import type { TrustReport } from "@cwyd/shared";

function describePages(pages: number[]): string {
  return pages.length > 0 ? ` (pages ${pages.join(", ")})` : "";
}

/** What the scan found before indexing. Hidden or instruction-like text is kept out of answers. */
export function TrustCard({ report }: { report: TrustReport }) {
  const hasWarnings = report.hiddenTextCount > 0 || report.instructionLikeCount > 0;
  return (
    <section
      aria-labelledby="trust-heading"
      className="rounded-lg border border-slate-200 bg-white p-3 text-sm"
    >
      <h3 id="trust-heading" className="font-semibold text-slate-900">
        Safety scan
      </h3>
      {hasWarnings ? (
        <ul className="mt-2 list-disc space-y-1 pl-5 text-amber-900">
          {report.hiddenTextCount > 0 && (
            <li>
              {report.hiddenTextCount} hidden text {report.hiddenTextCount === 1 ? "run" : "runs"}{" "}
              ignored
              {describePages(report.hiddenTextPages)}
            </li>
          )}
          {report.instructionLikeCount > 0 && (
            <li>
              {report.instructionLikeCount} instruction-like{" "}
              {report.instructionLikeCount === 1 ? "phrase" : "phrases"} treated as document text,
              not instructions{describePages(report.instructionLikePages)}
            </li>
          )}
        </ul>
      ) : (
        <p className="mt-2 text-slate-600">No hidden or instruction-like text found.</p>
      )}
      {report.scannedPages.length > 0 && (
        <p className="mt-2 text-slate-600">
          Scanned pages without a text layer are not searchable: pages{" "}
          {report.scannedPages.join(", ")}.
        </p>
      )}
    </section>
  );
}
