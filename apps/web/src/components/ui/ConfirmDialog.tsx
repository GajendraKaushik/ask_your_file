"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { Button } from "./Button";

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

/**
 * Asks before a destructive action. Focus starts on Cancel so Enter never confirms by accident, Tab
 * stays inside the dialog, and focus returns to the control that opened it when the dialog closes.
 */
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

  useEffect(() => {
    const openerElement = document.activeElement;
    cancelRef.current?.focus();
    return () => {
      if (openerElement instanceof HTMLElement && openerElement.isConnected) openerElement.focus();
      else if (fallbackFocusId) document.getElementById(fallbackFocusId)?.focus();
    };
  }, [fallbackFocusId]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !isBusy) onCancel();
      if (event.key === "Tab") keepFocusInside(event, dialogRef.current);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isBusy, onCancel]);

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

/** Wraps Tab and Shift+Tab between the dialog's first and last enabled buttons. */
function keepFocusInside(event: KeyboardEvent, dialog: HTMLElement | null): void {
  const buttons = Array.from(
    dialog?.querySelectorAll<HTMLButtonElement>("button:not(:disabled)") ?? [],
  );
  const first = buttons.at(0);
  const last = buttons.at(-1);
  if (!first || !last) return;
  const isOutside = !dialog?.contains(document.activeElement);
  if (event.shiftKey && (document.activeElement === first || isOutside)) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && (document.activeElement === last || isOutside)) {
    event.preventDefault();
    first.focus();
  }
}
