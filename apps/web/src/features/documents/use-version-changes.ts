"use client";

import type { VersionChangeSummary } from "@cwyd/shared";
import { useEffect, useState } from "react";
import { SessionExpiredError, messageForError } from "../../lib/api/api-error";
import { redirectToSignIn } from "../../lib/api/api-request";
import { getDocumentChanges } from "./documents-api";

type VersionChangesState =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "ready"; changes: VersionChangeSummary | null };

/** Reloads whenever the document, the comparison document or the current version changes. */
export function useVersionChanges(
  documentId: string,
  previousDocumentId: string | null,
  versionKey: string,
): VersionChangesState {
  const [state, setState] = useState<VersionChangesState>({ status: "loading" });

  useEffect(() => {
    let isCancelled = false;
    setState({ status: "loading" });
    getDocumentChanges(documentId, previousDocumentId)
      .then((changes) => {
        if (!isCancelled) setState({ status: "ready", changes });
      })
      .catch((error: unknown) => {
        if (isCancelled) return;
        if (error instanceof SessionExpiredError) return redirectToSignIn();
        setState({ status: "error", message: messageForError(error) });
      });
    return () => {
      isCancelled = true;
    };
  }, [documentId, previousDocumentId, versionKey]);

  return state;
}
