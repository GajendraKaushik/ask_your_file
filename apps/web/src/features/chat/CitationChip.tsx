import type { VerifiedClaim } from "@cwyd/shared";
import { formatCitationLabel } from "./citation-label";

interface CitationChipProps {
  source: Pick<VerifiedClaim, "documentTitle" | "versionNumber" | "pageNumber">;
  isDeleted: boolean;
}

export function CitationChip({ source, isDeleted }: CitationChipProps) {
  const label = formatCitationLabel(source, isDeleted);
  return (
    <span
      title={label}
      className={`inline-flex max-w-full items-center truncate rounded-full border px-2.5 py-0.5 text-xs ${isDeleted ? "border-slate-300 bg-slate-100 text-slate-500 line-through" : "border-brand-200 bg-brand-50 text-brand-800"}`}
    >
      {label}
    </span>
  );
}
