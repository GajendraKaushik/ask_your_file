"use client";

import type { DocumentSummary } from "@cwyd/shared";

interface DocumentScopeFilterProps {
  searchable: DocumentSummary[];
  selectedIds: string[];
  disabled: boolean;
  onChange: (selectedIds: string[]) => void;
}

/** Limits the next question to chosen documents. No selection means every searchable document. */
export function DocumentScopeFilter({
  searchable,
  selectedIds,
  disabled,
  onChange,
}: DocumentScopeFilterProps) {
  if (searchable.length === 0) return null;
  const toggle = (documentId: string, isChecked: boolean) =>
    onChange(
      isChecked ? [...selectedIds, documentId] : selectedIds.filter((id) => id !== documentId),
    );

  return (
    <fieldset className="rounded-lg border border-slate-200 bg-white p-3 text-sm">
      <legend className="px-1 font-medium text-slate-700">Answer from</legend>
      <div className="max-h-32 overflow-y-auto">
        <label className="flex items-center gap-2 py-0.5">
          <input
            type="checkbox"
            disabled={disabled}
            checked={selectedIds.length === 0}
            onChange={() => onChange([])}
          />
          All documents
        </label>
        {searchable.map((document) => (
          <label key={document.id} className="flex min-w-0 items-center gap-2 py-0.5">
            <input
              type="checkbox"
              disabled={disabled}
              checked={selectedIds.includes(document.id)}
              onChange={(event) => toggle(document.id, event.target.checked)}
            />
            <span className="min-w-0 truncate" title={document.title}>
              {document.title}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
