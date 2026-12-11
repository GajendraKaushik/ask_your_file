"use client";

import { useEffect, useRef, type RefObject } from "react";

interface ModalFocusOptions {
  initialFocus: RefObject<HTMLElement | null>;
  /** Element id to focus on close when the control that opened the dialog has been removed. */
  fallbackFocusId?: string;
  canEscape: boolean;
  onEscape: () => void;
}

/**
 * Moves focus into a modal when it opens, keeps Tab inside it, closes on Escape, and returns focus to
 * the opening control when it closes. Options are read at event time, so callers may pass fresh
 * callbacks each render without re-subscribing or moving focus.
 */
export function useModalFocus(
  dialogRef: RefObject<HTMLElement | null>,
  options: ModalFocusOptions,
): void {
  const latestOptions = useRef(options);
  useEffect(() => {
    latestOptions.current = options;
  });

  useEffect(() => {
    const openerElement = document.activeElement;
    latestOptions.current.initialFocus.current?.focus();
    return () => {
      const { fallbackFocusId } = latestOptions.current;
      if (openerElement instanceof HTMLElement && openerElement.isConnected) openerElement.focus();
      else if (fallbackFocusId) document.getElementById(fallbackFocusId)?.focus();
    };
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const { canEscape, onEscape } = latestOptions.current;
      if (event.key === "Escape" && canEscape) onEscape();
      if (event.key === "Tab") keepFocusInside(event, dialogRef.current);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [dialogRef]);
}

/** Wraps Tab and Shift+Tab between the dialog's first and last enabled, focusable controls. */
function keepFocusInside(event: KeyboardEvent, dialog: HTMLElement | null): void {
  const controls = Array.from(
    dialog?.querySelectorAll<HTMLElement>(
      "button:not(:disabled), a[href], input:not(:disabled), textarea:not(:disabled)",
    ) ?? [],
  );
  const first = controls.at(0);
  const last = controls.at(-1);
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
