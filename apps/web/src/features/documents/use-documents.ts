"use client";

import type { DocumentSummary } from "@cwyd/shared";
import { useCallback, useEffect, useState } from "react";
import { SessionExpiredError, messageForError } from "../../lib/api/api-error";
import { redirectToSignIn } from "../../lib/api/api-request";
import { listDocuments } from "./documents-api";
import { isStillProcessing } from "./document-status";

const POLL_INTERVAL_MS = 3000;
/** The free-tier server sleeps when idle; past this point the banner says it is waking up. */
const SLOW_START_MS = 4000;

interface DocumentsState {
  documents: DocumentSummary[] | null;
  loadError: string | null;
  isSlow: boolean;
  refresh: () => Promise<void>;
}

/** Loads the list and polls while anything is still processing. Polling stops on its own. */
export function useDocuments(): DocumentsState {
  const [documents, setDocuments] = useState<DocumentSummary[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isSlow, setIsSlow] = useState(false);

  const refresh = useCallback(async () => {
    const slowTimer = window.setTimeout(() => setIsSlow(true), SLOW_START_MS);
    try {
      setDocuments(await listDocuments());
      setLoadError(null);
    } catch (error) {
      if (error instanceof SessionExpiredError) redirectToSignIn();
      setLoadError(messageForError(error));
    } finally {
      window.clearTimeout(slowTimer);
      setIsSlow(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useEffect(() => {
    if (!documents || !isStillProcessing(documents)) return;
    const timer = window.setTimeout(() => void refresh(), POLL_INTERVAL_MS);
    return () => window.clearTimeout(timer);
  }, [documents, refresh]);

  return { documents, loadError, isSlow, refresh };
}
