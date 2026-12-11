export const MESSAGE_INTENTS = ["greeting", "help", "document_question"] as const;
export type MessageIntent = (typeof MESSAGE_INTENTS)[number];

const GREETING_PATTERN =
  /^(hi|hello|hey|good (morning|afternoon|evening)|thanks|thank you|bye|goodbye)[\s!.?]*$/i;
const HELP_PATTERN = /^(what can you do|help|how (do|does) (this|it) work|how do i use)/i;

/** Greetings and help requests are answered without retrieval, so they cost no model calls. */
export function classifyMessageIntent(question: string): MessageIntent {
  const text = question.trim();
  if (GREETING_PATTERN.test(text)) return "greeting";
  if (HELP_PATTERN.test(text)) return "help";
  return "document_question";
}
