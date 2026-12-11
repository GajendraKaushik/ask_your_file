import type { DocumentSummary } from "@cwyd/shared";
import { StatusBadge } from "./StatusBadge";

interface DocumentListProps {
  documents: DocumentSummary[];
  selectedId: string | null;
  onSelect: (documentId: string) => void;
}

/** Scrolls inside its own box so a long list never pushes the upload area out of view. */
export function DocumentList({ documents, selectedId, onSelect }: DocumentListProps) {
  return (
    <ul
      aria-label="Your documents"
      className="max-h-[60vh] divide-y divide-slate-200 overflow-y-auto rounded-lg border border-slate-200 bg-white"
    >
      {documents.map((document) => (
        <li key={document.id}>
          <button
            type="button"
            onClick={() => onSelect(document.id)}
            aria-current={selectedId === document.id ? "true" : undefined}
            className={`flex w-full min-w-0 items-center justify-between gap-3 px-3 py-2.5 text-left focus-visible:ring-2 focus-visible:ring-brand-600 focus-visible:outline-none ${selectedId === document.id ? "bg-brand-50" : "hover:bg-slate-50"}`}
          >
            <span
              className="min-w-0 truncate text-sm font-medium text-slate-900"
              title={document.title}
            >
              {document.title}
            </span>
            <StatusBadge version={document.latestVersion} />
          </button>
        </li>
      ))}
    </ul>
  );
}
