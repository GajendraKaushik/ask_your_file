import type { AnswerResult, VerifiedClaim } from "@cwyd/shared";
import { Button } from "../../components/ui/Button";
import { AnswerStateBanner } from "./AnswerStateBanner";
import { CitationChip } from "./CitationChip";
import { MarkdownText } from "./MarkdownText";
import { RetrievalTrace } from "./RetrievalTrace";

const STAGE_LABELS = {
  searching: "Searching your documents…",
  reading: "Reading the best passages…",
  verifying: "Checking every quote…",
} as const;

interface AssistantMessageProps {
  text: string | null;
  answer: AnswerResult | null;
  stage: keyof typeof STAGE_LABELS | null;
  errorMessage: string | null;
  /** Null while the document list is still loading, so no citation is called deleted by mistake. */
  knownDocumentIds: Set<string> | null;
  onRetry: (() => void) | null;
  /** Null when citations cannot be opened, as while a reply is still streaming. */
  onOpenSource: ((claim: VerifiedClaim) => void) | null;
}

export function AssistantMessage({
  text,
  answer,
  stage,
  errorMessage,
  knownDocumentIds,
  onRetry,
  onOpenSource,
}: AssistantMessageProps) {
  const hasContent = text !== null || answer !== null;
  return (
    <div className="flex flex-col gap-3 rounded-xl bg-white p-4 shadow-sm">
      {!hasContent && !errorMessage && stage && (
        <p role="status" className="text-sm text-slate-600">
          {STAGE_LABELS[stage]}
        </p>
      )}
      {text !== null && text !== "" && <MarkdownText text={text} />}
      {answer && (
        <>
          <AnswerStateBanner
            state={answer.state}
            missingAspects={answer.state === "partial" ? answer.missingAspects : undefined}
          />
          {answer.claims.length > 0 && (
            <ul aria-label="Sources" className="flex flex-wrap gap-2">
              {answer.claims.map((claim, position) => (
                <li key={`${position}-${claim.chunkId}`} className="max-w-full">
                  <CitationChip
                    source={claim}
                    isDeleted={knownDocumentIds !== null && !knownDocumentIds.has(claim.documentId)}
                    onOpen={onOpenSource ? () => onOpenSource(claim) : null}
                  />
                </li>
              ))}
            </ul>
          )}
          <RetrievalTrace trace={answer.trace} />
        </>
      )}
      {errorMessage && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800"
        >
          <span>{errorMessage}</span>
          {onRetry && (
            <Button variant="secondary" onClick={onRetry} className="px-3 py-1">
              Try again
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
