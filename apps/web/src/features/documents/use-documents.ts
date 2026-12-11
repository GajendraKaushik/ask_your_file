"use client";

import type { DocumentSummary } from "@cwyd/shared";
import { useCallback, useEffect, useRef, useState } from "react";
import { SessionExpiredError, messageForError } from "../../lib/api/api-error";
import { redirectToSignIn } from "../../lib/api/api-request";
import { isStillProcessing } from "./document-status";
import { listDocuments } from "./documents-api";

const POLL_INTERVAL_MS = 3000;
/** Automatic polling stops after this many rounds (about two minutes); a manual refresh starts it again. */
const MAX_AUTOMATIC_POLLS = 40;
/** The free-tier server sleeps when idle; past this point the banner says it is waking up. */
const SLOW_START_MS = 4000;

interface DocumentsState {
  documents: DocumentSummary[] | null;
  loadError: string | null;
  isSlow: boolean;
  refresh: () => Promise<void>;
}

/**
 * Loads the list and polls while anything is still processing. Polling continues after a failed
 * load, and it stops after MAX_AUTOMATIC_POLLS rounds so a stuck document cannot poll forever.
 */
export function useDocuments(): DocumentsState {
  const [documents, setDocuments] = useState<DocumentSummary[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isSlow, setIsSlow] = useState(false);
  const [loadCount, setLoadCount] = useState(0);
  const automaticPollsLeftRef = useRef(MAX_AUTOMATIC_POLLS);

  const load = useCallback(async () => {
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
      setLoadCount((count) => count + 1);
    }
  }, []);

  const refresh = useCallback(async () => {
    automaticPollsLeftRef.current = MAX_AUTOMATIC_POLLS;
    await load();
  }, [load]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (!documents || !isStillProcessing(documents) || automaticPollsLeftRef.current === 0) return;
    const timer = window.setTimeout(() => {
      automaticPollsLeftRef.current -= 1;
      void load();
    }, POLL_INTERVAL_MS);
    return () => window.clearTimeout(timer);
  }, [documents, loadCount, load]);

  return { documents, loadError, isSlow, refresh };
}
