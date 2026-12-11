import type { VerifiedClaim } from "@cwyd/shared";
import { formatCitationLabel } from "./citation-label";

interface CitationChipProps {
  source: Pick<VerifiedClaim, "documentTitle" | "versionNumber" | "pageNumber">;
  isDeleted: boolean;
  /** Opens the cited page. Null when the source can't be opened, such as a deleted document. */
  onOpen: (() => void) | null;
}

export function CitationChip({ source, isDeleted, onOpen }: CitationChipProps) {
  const label = formatCitationLabel(source, isDeleted);
  const className = `inline-flex max-w-full items-center truncate rounded-full border px-2.5 py-0.5 text-xs ${isDeleted ? "border-slate-300 bg-slate-100 text-slate-500 line-through" : "border-brand-200 bg-brand-50 text-brand-800"}`;
  if (!onOpen || isDeleted) {
    return (
      <span title={label} className={className}>
        {label}
      </span>
    );
  }
  return (
    <button
      type="button"
      onClick={onOpen}
      title={`Open ${label}`}
      className={`${className} hover:bg-brand-100 focus-visible:ring-2 focus-visible:ring-brand-600 focus-visible:outline-none`}
    >
      {label}
    </button>
  );
}
