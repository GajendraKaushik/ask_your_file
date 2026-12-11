import { FOLLOW_UP_MAX_WORDS } from "./chat-settings.js";

/**
 * A short follow-up such as "and for refunds?" is searched together with the question before it,
 * so retrieval has the subject. Longer questions stand on their own.
 */
export function buildStandaloneQuestion(
  question: string,
  previousQuestion: string | undefined,
): string {
  if (!previousQuestion) return question;
  const wordCount = question.trim().split(/\s+/).length;
  return wordCount <= FOLLOW_UP_MAX_WORDS ? `${previousQuestion} ${question}` : question;
}
