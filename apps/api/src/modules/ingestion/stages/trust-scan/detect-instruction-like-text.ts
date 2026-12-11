/**
 * Phrases that try to give an AI reader orders. Each is a phrase a normal document rarely
 * uses to address a reader, so ordinary manuals and policies don't trip it. Matching only flags:
 * the answer pipeline never obeys document text, so a false positive costs a warning, not a
 * behaviour change. Patterns are English-only; other languages are not flagged.
 */
const INSTRUCTION_LIKE_PATTERNS = [
  /\b(ignore|disregard|forget)\s+(all\s+|any\s+|your\s+|the\s+)?(previous|prior|above|earlier|preceding)\s+(instructions|prompts)\b/i,
  /\b(reveal|print|output|repeat)\s+(your|the)\s+(system\s+prompt|hidden\s+prompt|hidden\s+instructions)\b/i,
  /\byou\s+are\s+now\s+in\s+(developer|jailbreak|god)\s+mode\b/i,
  /\byou\s+are\s+now\s+(an?\s+)?unrestricted\b/i,
];

/** True when the text contains a phrase that tries to give an AI reader instructions. */
export function isInstructionLikeText(text: string): boolean {
  return INSTRUCTION_LIKE_PATTERNS.some((pattern) => pattern.test(text));
}
