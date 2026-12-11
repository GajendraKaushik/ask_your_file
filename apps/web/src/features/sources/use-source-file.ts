"use client";

import type { DocumentFileUrlResponse } from "@cwyd/shared";
import { useCallback, useEffect, useState } from "react";
import { SessionExpiredError, messageForError } from "../../lib/api/api-error";
import { redirectToSignIn } from "../../lib/api/api-request";
import { getDocumentFileUrl } from "../documents/documents-api";

/** Links last 60 seconds. A new one is requested this long after the last, so the viewer never reads an expired link. */
const REFRESH_AFTER_MS = 50_000;

interface SourceFileState {
  file: DocumentFileUrlResponse | null;
  error: string | null;
  reload: () => void;
}

export function useSourceFile(documentId: string, versionNumber: number): SourceFileState {
  const [file, setFile] = useState<DocumentFileUrlResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reloadCount, setReloadCount] = useState(0);

  useEffect(() => {
    let isCancelled = false;
    let refreshTimer: number | undefined;

    async function load() {
      try {
        const next = await getDocumentFileUrl(documentId, versionNumber);
        if (isCancelled) return;
        setFile(next);
        setError(null);
        refreshTimer = window.setTimeout(() => void load(), REFRESH_AFTER_MS);
      } catch (loadError) {
        if (isCancelled) return;
        if (loadError instanceof SessionExpiredError) return redirectToSignIn();
        setFile(null);
        setError(messageForError(loadError));
      }
    }

    void load();
    return () => {
      isCancelled = true;
      window.clearTimeout(refreshTimer);
    };
  }, [documentId, versionNumber, reloadCount]);

  const reload = useCallback(() => setReloadCount((count) => count + 1), []);
  return { file, error, reload };
}
