"use client";

import { useEffect, useRef } from "react";
import { Button } from "../../components/ui/Button";

interface DeleteDocumentDialogProps {
  title: string;
  isDeleting: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

/** Asks before deleting. Focus starts on Cancel, so Enter never deletes by accident. */
export function DeleteDocumentDialog({
  title,
  isDeleting,
  onConfirm,
  onCancel,
}: DeleteDocumentDialogProps) {
  const cancelRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    cancelRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !isDeleting) onCancel();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isDeleting, onCancel]);

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-900/40 p-4">
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="delete-title"
        aria-describedby="delete-body"
        className="w-full max-w-md rounded-xl bg-white p-5 shadow-xl"
      >
        <h2 id="delete-title" className="text-lg font-semibold text-slate-900">
          Delete this document?
        </h2>
        <p id="delete-body" className="mt-2 text-sm text-slate-600">
          “{title}” and all its versions will be removed. Answers that cited it will be marked as
          deleted sources.
        </p>
        <div className="mt-5 flex justify-end gap-2">
          <Button ref={cancelRef} variant="secondary" onClick={onCancel} disabled={isDeleting}>
            Cancel
          </Button>
          <Button
            variant="primary"
            className="bg-red-600 hover:bg-red-700"
            onClick={onConfirm}
            isLoading={isDeleting}
          >
            Delete document
          </Button>
        </div>
      </div>
    </div>
  );
}
