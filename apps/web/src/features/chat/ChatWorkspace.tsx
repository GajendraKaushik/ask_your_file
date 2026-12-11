"use client";

import type { ChatSummary, VerifiedClaim } from "@cwyd/shared";
import { useState } from "react";
import { ConfirmDialog } from "../../components/ui/ConfirmDialog";
import { Toaster } from "../../components/ui/Toaster";
import { useToasts } from "../../components/ui/use-toasts";
import { SessionExpiredError, messageForError } from "../../lib/api/api-error";
import { redirectToSignIn } from "../../lib/api/api-request";
import { useDocuments } from "../documents/use-documents";
import { ChatSidebar } from "./ChatSidebar";
import { ChatThread } from "./ChatThread";
import { DocumentScopeFilter } from "./DocumentScopeFilter";
import { MessageComposer } from "./MessageComposer";
import { SourceDrawer } from "../sources/SourceDrawer";
import { deleteChat, renameChat } from "./chat-api";
import { collectSuggestedQuestions } from "./suggested-questions";
import { useChatList } from "./use-chat-list";
import { useChatThread } from "./use-chat-thread";

export function ChatWorkspace() {
  const { chats, listError, reload } = useChatList();
  const thread = useChatThread(reload);
  const { documents } = useDocuments();
  const { toasts, showToast, dismissToast } = useToasts();
  const [scopeIds, setScopeIds] = useState<string[]>([]);
  const [pendingDelete, setPendingDelete] = useState<ChatSummary | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [openClaim, setOpenClaim] = useState<VerifiedClaim | null>(null);

  const searchable = documents?.filter((document) => document.activeVersion !== null) ?? [];
  const activeScope = scopeIds.filter((id) => searchable.some((document) => document.id === id));
  /** A selection never widens: if every chosen document is gone, the server finds nothing instead of searching all. */
  const scopeForQuestion = scopeIds.length > 0 ? scopeIds : undefined;
  const isReady = documents !== null && searchable.length > 0;

  async function handleRename(chatId: string, title: string) {
    try {
      await renameChat(chatId, title);
      await reload();
    } catch (error) {
      if (error instanceof SessionExpiredError) return redirectToSignIn();
      showToast(messageForError(error), "error");
    }
  }

  async function confirmDelete() {
    if (!pendingDelete) return;
    setIsDeleting(true);
    try {
      await deleteChat(pendingDelete.id);
      if (thread.activeChatId === pendingDelete.id) thread.selectChat(null);
      await reload();
      setPendingDelete(null);
    } catch (error) {
      if (error instanceof SessionExpiredError) return redirectToSignIn();
      showToast(messageForError(error), "error");
    } finally {
      setIsDeleting(false);
    }
  }

  return (
    <div className="mx-auto grid w-full max-w-5xl flex-1 gap-4 p-4 md:grid-cols-[16rem_minmax(0,1fr)]">
      <ChatSidebar
        chats={chats}
        listError={listError}
        activeChatId={thread.activeChatId}
        onNew={() => thread.selectChat(null)}
        onSelect={thread.selectChat}
        onRename={handleRename}
        onDelete={setPendingDelete}
      />
      <section
        aria-label="Conversation"
        className="flex min-w-0 flex-col gap-3 rounded-xl bg-white p-4 shadow-sm"
      >
        {thread.historyError && (
          <p
            role="alert"
            className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800"
          >
            {thread.historyError}
          </p>
        )}
        <DocumentScopeFilter
          searchable={searchable}
          selectedIds={activeScope}
          disabled={thread.isStreaming}
          onChange={setScopeIds}
        />
        <ChatThread
          messages={thread.messages}
          pending={thread.pending}
          documents={documents}
          suggestions={collectSuggestedQuestions(searchable)}
          isLoadingHistory={thread.isLoadingHistory}
          onRetry={thread.retry}
          onOpenSource={setOpenClaim}
          onSuggest={(question) => thread.send(question, scopeForQuestion)}
        />
        <MessageComposer
          isBusy={thread.isStreaming}
          isUnavailable={!isReady}
          onSend={(question) => thread.send(question, scopeForQuestion)}
        />
      </section>
      {pendingDelete && (
        <ConfirmDialog
          heading="Delete this conversation?"
          description={`“${pendingDelete.title}” and its messages will be removed. Your documents are not affected.`}
          confirmLabel="Delete conversation"
          isBusy={isDeleting}
          fallbackFocusId="new-chat-button"
          onConfirm={() => void confirmDelete()}
          onCancel={() => setPendingDelete(null)}
        />
      )}
      {openClaim && <SourceDrawer claim={openClaim} onClose={() => setOpenClaim(null)} />}
      <Toaster toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}
