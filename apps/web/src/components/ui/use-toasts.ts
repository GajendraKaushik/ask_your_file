"use client";

import { useCallback, useEffect, useState } from "react";

const TOAST_LIFETIME_MS = 5000;

export interface Toast {
  id: number;
  message: string;
  tone: "success" | "error";
}

/** Short messages that disappear on their own; the region that shows them is announced to screen readers. */
export function useToasts() {
  const [toasts, setToasts] = useState<Toast[]>([]);

  const showToast = useCallback((message: string, tone: Toast["tone"]) => {
    setToasts((current) => [...current, { id: Date.now() + Math.random(), message, tone }]);
  }, []);

  useEffect(() => {
    if (toasts.length === 0) return;
    const timer = window.setTimeout(
      () => setToasts((current) => current.slice(1)),
      TOAST_LIFETIME_MS,
    );
    return () => window.clearTimeout(timer);
  }, [toasts]);

  return { toasts, showToast };
}
