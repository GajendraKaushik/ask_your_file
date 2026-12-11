"use client";

import type { DocumentFileUrlResponse } from "@cwyd/shared";
import { useEffect, useState } from "react";
import { SessionExpiredError, messageForError } from "../../lib/api/api-error";
import { redirectToSignIn } from "../../lib/api/api-request";
import { getDocumentFileUrl } from "../documents/documents-api";

interface SourceFileState {
  file: DocumentFileUrlResponse | null;
  error: string | null;
  reload: () => void;
}

/**
 * A short-lived link to the cited version. The viewer downloads the file once, so the link is needed
 * only when a source opens; reloading asks for a new one.
 */
export function useSourceFile(documentId: string, versionNumber: number): SourceFileState {
  const [file, setFile] = useState<DocumentFileUrlResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reloadCount, setReloadCount] = useState(0);

  useEffect(() => {
    let isCancelled = false;
    setFile(null);
    setError(null);
    getDocumentFileUrl(documentId, versionNumber)
      .then((next) => {
        if (!isCancelled) setFile(next);
      })
      .catch((loadError: unknown) => {
        if (isCancelled) return;
        if (loadError instanceof SessionExpiredError) return redirectToSignIn();
        setError(messageForError(loadError));
      });
    return () => {
      isCancelled = true;
    };
  }, [documentId, versionNumber, reloadCount]);

  return { file, error, reload: () => setReloadCount((count) => count + 1) };
}
