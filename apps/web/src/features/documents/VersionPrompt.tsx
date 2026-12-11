"use client";

import type { DocumentLink } from "@cwyd/shared";
import { Button } from "../../components/ui/Button";

interface VersionPromptProps {
  previous: DocumentLink;
  isBusy: boolean;
  onReplace: () => void;
  onKeepBoth: () => void;
}

/** Asks whether this document replaces an older one it looks like. Nothing changes until the user answers. */
export function VersionPrompt({ previous, isBusy, onReplace, onKeepBoth }: VersionPromptProps) {
  return (
    <section
      aria-labelledby="version-prompt-title"
      className="flex flex-col gap-2 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm"
    >
      <h3 id="version-prompt-title" className="font-medium text-slate-900 break-words">
        Is this a new version of “{previous.title}”?
      </h3>
      <p className="text-slate-700">
        The title and most of the text match. Replacing it stops “{previous.title}” being searched.
        Keeping both leaves it as it is.
      </p>
      <div className="flex flex-wrap gap-2">
        <Button variant="primary" onClick={onReplace} disabled={isBusy}>
          Replace it
        </Button>
        <Button variant="secondary" onClick={onKeepBoth} disabled={isBusy}>
          Keep both
        </Button>
      </div>
    </section>
  );
}
