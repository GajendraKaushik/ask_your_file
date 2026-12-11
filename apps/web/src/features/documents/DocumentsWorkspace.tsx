"use client";

import type { DocumentSummary } from "@cwyd/shared";
import Link from "next/link";
import { useState } from "react";
import { ChatIcon, RefreshIcon } from "../../components/ui/AppIcons";
import { Toaster } from "../../components/ui/Toaster";
import { useToasts } from "../../components/ui/use-toasts";
import { SessionExpiredError, messageForError } from "../../lib/api/api-error";
import { redirectToSignIn } from "../../lib/api/api-request";
import {
  deleteDocument,
  keepDocumentSeparate,
  replacePreviousDocument,
  uploadDocument,
} from "./documents-api";
import { ConfirmDialog } from "../../components/ui/ConfirmDialog";
import { DocumentDrawer } from "./DocumentDrawer";
import { DocumentList } from "./DocumentList";
import { findUploadProblem } from "./validate-upload-file";
import { ServerStatusBanner } from "./ServerStatusBanner";
import { UploadDropzone } from "./UploadDropzone";
import { useDocuments } from "./use-documents";
import { ERROR_MESSAGES, type DocumentLink } from "@cwyd/shared";
import { announceUsageChanged } from "../usage/usage-events";

export function DocumentsWorkspace() {
  const { documents, loadError, isSlow, refresh } = useDocuments();
  const { toasts, showToast, dismissToast } = useToasts();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [pendingDelete, setPendingDelete] = useState<DocumentSummary | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [isDeciding, setIsDeciding] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const selected = documents?.find((document) => document.id === selectedId) ?? null;
  const isUploading = uploadProgress !== null;

  async function handleRefresh() {
    setIsRefreshing(true);
    try {
      await refresh();
    } finally {
      setIsRefreshing(false);
    }
  }

  async function handleFile(file: File, replaceDocumentId?: string) {
    const problem = findUploadProblem(file);
    if (problem) {
      showToast(ERROR_MESSAGES[problem], "error");
      return;
    }
    setUploadProgress(0);
    try {
      await uploadDocument(file, { replaceDocumentId, onProgress: setUploadProgress });
      showToast(
        replaceDocumentId
          ? "New version uploaded. It will be ready shortly."
          : "Uploaded. Processing has started.",
        "success",
      );
      announceUsageChanged();
      await refresh();
    } catch (error) {
      if (error instanceof SessionExpiredError) return redirectToSignIn();
      showToast(messageForError(error), "error");
    } finally {
      setUploadProgress(null);
    }
  }

  async function decideVersion(previous: DocumentLink, decision: "replace" | "keep") {
    if (!selected) return;
    setIsDeciding(true);
    try {
      if (decision === "replace") {
        await replacePreviousDocument(selected.id, previous.documentId);
        showToast(`Replaced “${previous.title}”. It is no longer searched.`, "success");
      } else {
        await keepDocumentSeparate(selected.id, previous.documentId);
        showToast("Both documents will be kept.", "success");
      }
      await refresh();
    } catch (error) {
      if (error instanceof SessionExpiredError) return redirectToSignIn();
      showToast(messageForError(error), "error");
    } finally {
      setIsDeciding(false);
    }
  }

  async function confirmDelete() {
    if (!pendingDelete) return;
    setIsDeleting(true);
    try {
      const receipt = await deleteDocument(pendingDelete.id);
      if (receipt.remainingReferenceCount === 0) {
        showToast(`Deleted “${pendingDelete.title}”.`, "success");
      } else {
        showToast(
          `“${pendingDelete.title}” could not be fully deleted. Try again in a moment.`,
          "error",
        );
      }
      setSelectedId(null);
      setPendingDelete(null);
      await refresh();
    } catch (error) {
      if (error instanceof SessionExpiredError) return redirectToSignIn();
      showToast(messageForError(error), "error");
    } finally {
      setIsDeleting(false);
    }
  }

  return (
    <div className="mx-auto grid w-full max-w-5xl gap-4 p-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <div className="flex min-w-0 flex-col gap-3">
        <Link
          href="/chat"
          className="inline-flex items-center gap-2 self-center rounded-lg px-3 py-1.5 text-sm font-medium text-sky-700 hover:bg-sky-50"
        >
          <ChatIcon />
          Back to chat
        </Link>
        <ServerStatusBanner isWakingUp={isSlow} />
        <UploadDropzone
          disabled={isUploading}
          progress={uploadProgress}
          onFileChosen={(file) => void handleFile(file)}
        />
        <div className="flex justify-center">
          <button
            type="button"
            onClick={() => void handleRefresh()}
            disabled={isRefreshing}
            className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium text-brand-700 hover:bg-brand-50 disabled:opacity-60"
          >
            <RefreshIcon className={isRefreshing ? "animate-spin" : undefined} />
            Refresh list
          </button>
        </div>
        {loadError && (
          <div
            role="alert"
            className="flex items-center justify-between gap-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800"
          >
            <span>{loadError}</span>
            <button type="button" onClick={() => void refresh()} className="font-medium underline">
              Try again
            </button>
          </div>
        )}
        {documents === null && !loadError && (
          <p className="text-sm text-slate-600">Loading your documents…</p>
        )}
        {documents?.length === 0 && (
          <p className="rounded-lg border border-slate-200 bg-white p-4 text-sm text-slate-600">
            No documents yet. Upload one to start asking questions about it.
          </p>
        )}
        {documents && documents.length > 0 && (
          <DocumentList
            documents={documents}
            selectedId={selectedId}
            onSelect={(documentId) => setSelectedId(documentId)}
          />
        )}
      </div>
      <div className="min-w-0">
        {selected ? (
          <DocumentDrawer
            document={selected}
            isBusy={isUploading || isDeleting || isDeciding}
            onClose={() => setSelectedId(null)}
            onReplacePrevious={(previous) => void decideVersion(previous, "replace")}
            onKeepBoth={(previous) => void decideVersion(previous, "keep")}
            onReplace={(file) => void handleFile(file, selected.id)}
            onDelete={() => setPendingDelete(selected)}
          />
        ) : (
          <p className="text-center text-sm text-slate-500">
            Select a document to see its safety scan and actions.
          </p>
        )}
      </div>
      {pendingDelete && (
        <ConfirmDialog
          heading="Delete this document?"
          description={`“${pendingDelete.title}” and all its versions will be removed. Answers that cited it will be replaced with a note that its source was deleted.`}
          confirmLabel="Delete document"
          isBusy={isDeleting}
          onConfirm={() => void confirmDelete()}
          onCancel={() => setPendingDelete(null)}
        />
      )}
      <Toaster toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}
