"use client";

import { useVersionChanges } from "./use-version-changes";

interface VersionChangesPanelProps {
  documentId: string;
  previousDocumentId: string | null;
  /** Title of the document it is compared with, when that is a replaced document rather than an earlier version. */
  comparedWithTitle: string | null;
  versionKey: string;
}

/** Sections added, removed or changed since the version it is compared with. Renders nothing when there is no earlier version. */
export function VersionChangesPanel({
  documentId,
  previousDocumentId,
  comparedWithTitle,
  versionKey,
}: VersionChangesPanelProps) {
  const state = useVersionChanges(documentId, previousDocumentId, versionKey);
  if (state.status === "loading") {
    return (
      <p role="status" className="text-sm text-slate-600">
        Comparing with the earlier version…
      </p>
    );
  }
  if (state.status === "error") {
    return (
      <p role="alert" className="text-sm text-red-800">
        Changes could not be loaded. {state.message}
      </p>
    );
  }
  if (!state.changes) return null;
  const { previousVersionNumber, addedSections, removedSections, changedSections } = state.changes;
  const hasChanges = addedSections.length + removedSections.length + changedSections.length > 0;
  return (
    <section aria-labelledby="changes-title" className="flex flex-col gap-2 text-sm">
      <h3 id="changes-title" className="font-medium text-slate-900">
        {comparedWithTitle
          ? `Changes since “${comparedWithTitle}”`
          : `Changes since version ${previousVersionNumber}`}
      </h3>
      {!hasChanges && <p className="text-slate-600">No section changed.</p>}
      <ChangeList label="Added" sections={addedSections} />
      <ChangeList label="Removed" sections={removedSections} />
      <ChangeList label="Changed" sections={changedSections} />
    </section>
  );
}

function ChangeList({ label, sections }: { label: string; sections: string[] }) {
  if (sections.length === 0) return null;
  return (
    <div>
      <h4 className="font-medium text-slate-700">{label}</h4>
      <ul className="list-disc pl-5 text-slate-800">
        {sections.map((section, position) => (
          <li key={`${position}-${section}`} className="break-words">
            {section || "Untitled section"}
          </li>
        ))}
      </ul>
    </div>
  );
}
