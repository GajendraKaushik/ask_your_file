import type { ChatMessage, DocumentSummary, VerifiedClaim } from "@cwyd/shared";
import { AssistantMessage } from "./AssistantMessage";
import { EmptyChatState } from "./EmptyChatState";
import type { PendingAnswer } from "./use-chat-thread";

interface ChatThreadProps {
  messages: ChatMessage[];
  pending: PendingAnswer | null;
  documents: DocumentSummary[] | null;
  suggestions: string[];
  isLoadingHistory: boolean;
  onRetry: () => void;
  onSuggest: (question: string) => void;
  onOpenSource: (claim: VerifiedClaim) => void;
}

/** Saved messages first, then the answer being streamed or retried. */
export function ChatThread({
  messages,
  pending,
  documents,
  suggestions,
  isLoadingHistory,
  onRetry,
  onSuggest,
  onOpenSource,
}: ChatThreadProps) {
  const knownDocumentIds = documents ? new Set(documents.map((document) => document.id)) : null;
  const hasSearchableDocuments =
    documents?.some((document) => document.activeVersion !== null) ?? false;
  const isEmpty = messages.length === 0 && pending === null && !isLoadingHistory;

  return (
    <div className="flex flex-col gap-4">
      {isLoadingHistory && (
        <p role="status" className="text-sm text-slate-500">
          Loading conversation…
        </p>
      )}
      {isEmpty && (
        <EmptyChatState
          hasSearchableDocuments={hasSearchableDocuments}
          suggestions={suggestions}
          onSuggest={onSuggest}
        />
      )}
      {messages.map((message) =>
        message.role === "user" ? (
          <UserBubble key={message.id} text={message.content} />
        ) : (
          <AssistantMessage
            key={message.id}
            text={message.content}
            answer={message.answer}
            stage={null}
            errorMessage={null}
            knownDocumentIds={knownDocumentIds}
            onRetry={null}
            onOpenSource={onOpenSource}
          />
        ),
      )}
      {pending && (
        <>
          <UserBubble text={pending.question} />
          <AssistantMessage
            text={pending.draft.replyText ?? pending.draft.answer?.summary ?? null}
            answer={pending.draft.answer}
            stage={pending.draft.stage}
            errorMessage={pending.isFailed ? pending.draft.errorMessage : null}
            knownDocumentIds={knownDocumentIds}
            onRetry={pending.isFailed ? onRetry : null}
            onOpenSource={pending.isFailed ? onOpenSource : null}
          />
        </>
      )}
    </div>
  );
}

function UserBubble({ text }: { text: string }) {
  return (
    <div className="ml-auto max-w-[85%] rounded-xl bg-brand-600 px-4 py-2 text-sm break-words whitespace-pre-wrap text-white">
      {text}
    </div>
  );
}
