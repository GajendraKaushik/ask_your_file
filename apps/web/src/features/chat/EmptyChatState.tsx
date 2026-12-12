import Link from "next/link";
import { Button } from "../../components/ui/Button";

interface EmptyChatStateProps {
  hasSearchableDocuments: boolean;
  suggestions: string[];
  onSuggest: (question: string) => void;
}

/** Guides a new user to their first document, or offers questions the scan already prepared. */
export function EmptyChatState({
  hasSearchableDocuments,
  suggestions,
  onSuggest,
}: EmptyChatStateProps) {
  if (!hasSearchableDocuments) {
    return (
      <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed border-slate-300 bg-white p-6 text-center">
        <p className="font-medium text-slate-900">Upload a document to start asking questions</p>
        <p className="text-sm text-slate-600">
          Answers come only from documents you upload, with quotes you can check.
        </p>
        <Link href="/documents" className="mt-2 text-sm font-medium text-brand-700 underline">
          Go to your documents
        </Link>
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-2 rounded-xl border border-dashed border-slate-300 bg-white p-6">
      <p className="font-medium text-slate-900">Ask a question about your documents</p>
      {suggestions.length > 0 && (
        <>
          <p className="text-sm text-slate-600">Or try one of these:</p>
          <ul className="flex flex-col items-start gap-2">
            {suggestions.map((question) => (
              <li key={question} className="max-w-full">
                <Button
                  variant="secondary"
                  onClick={() => onSuggest(question)}
                  className="question-chip max-w-full text-left"
                >
                  {question}
                </Button>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
