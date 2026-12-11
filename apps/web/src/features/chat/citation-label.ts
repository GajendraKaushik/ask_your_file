interface CitationSource {
  documentTitle: string;
  versionNumber: number;
  pageNumber: number;
}

/** "Policy · v2 · p. 4", or "Source deleted" when the cited document no longer exists. */
export function formatCitationLabel(source: CitationSource, isDeleted: boolean): string {
  if (isDeleted) return "Source deleted";
  return `${source.documentTitle} · v${source.versionNumber} · p. ${source.pageNumber}`;
}
