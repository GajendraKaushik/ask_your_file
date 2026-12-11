import type { DocumentSummary } from "@cwyd/shared";

const MAX_SUGGESTIONS = 4;

/** Questions proposed by the safety scan of searchable documents, without repeats. */
export function collectSuggestedQuestions(documents: DocumentSummary[]): string[] {
  const questions = documents
    .flatMap((document) => document.activeVersion?.trustReport?.suggestedQuestions ?? [])
    .map((question) => question.trim())
    .filter((question) => question.length > 0);
  const firstByKey = new Map<string, string>();
  for (const question of questions) {
    const key = question.toLowerCase();
    if (!firstByKey.has(key)) firstByKey.set(key, question);
  }
  return [...firstByKey.values()].slice(0, MAX_SUGGESTIONS);
}
