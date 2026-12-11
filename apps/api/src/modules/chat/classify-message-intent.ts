export const MESSAGE_INTENTS = ["greeting", "help", "document_question"] as const;
export type MessageIntent = (typeof MESSAGE_INTENTS)[number];

const GREETING_PATTERN =
  /^(hi|hello|hey|good (morning|afternoon|evening)|thanks|thank you|bye|goodbye)[\s!.?]*$/i;
const HELP_PATTERNS = [
  /^(what can you do|help)[\s!.?]*$/i,
  /^how (do|does) (this|it) work[\s!.?]*$/i,
  /^how do i use (this|the) app[\s!.?]*$/i,
];

/**
 * Greetings and help requests are answered without retrieval, so they cost no model calls. Help is
 * matched on the whole message: a question that merely starts with "what can you do" is a question.
 */
export function classifyMessageIntent(question: string): MessageIntent {
  const text = question.trim();
  if (GREETING_PATTERN.test(text)) return "greeting";
  if (HELP_PATTERNS.some((pattern) => pattern.test(text))) return "help";
  return "document_question";
}
