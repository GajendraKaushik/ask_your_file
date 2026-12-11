"use client";

import { useRef, type ReactNode } from "react";
import { Button } from "./Button";
import { useModalFocus } from "./use-modal-focus";

interface ConfirmDialogProps {
  heading: string;
  description: ReactNode;
  confirmLabel: string;
  isBusy: boolean;
  /** Element id to focus on close when the control that opened the dialog has been removed. */
  fallbackFocusId?: string;
  onConfirm: () => void;
  onCancel: () => void;
}

/** Asks before a destructive action. Focus starts on Cancel so Enter never confirms by accident. */
export function ConfirmDialog({
  heading,
  description,
  confirmLabel,
  isBusy,
  fallbackFocusId,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  useModalFocus(dialogRef, {
    initialFocus: cancelRef,
    fallbackFocusId,
    canEscape: !isBusy,
    onEscape: onCancel,
  });

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-900/40 p-4">
      <div
        ref={dialogRef}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="confirm-title"
        aria-describedby="confirm-body"
        className="w-full max-w-md rounded-xl bg-white p-5 shadow-xl"
      >
        <h2 id="confirm-title" className="text-lg font-semibold text-slate-900">
          {heading}
        </h2>
        <div id="confirm-body" className="mt-2 text-sm text-slate-600">
          {description}
        </div>
        <div className="mt-5 flex justify-end gap-2">
          <Button ref={cancelRef} variant="secondary" onClick={onCancel} disabled={isBusy}>
            Cancel
          </Button>
          <Button
            variant="primary"
            className="bg-red-600 hover:bg-red-700"
            onClick={onConfirm}
            isLoading={isBusy}
          >
            {confirmLabel}
          </Button>
        </div>
      </div>
    </div>
  );
}
