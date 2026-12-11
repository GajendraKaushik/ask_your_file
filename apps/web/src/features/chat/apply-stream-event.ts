import type { AnswerResult, AnswerStreamEvent, AnswerStreamStage } from "@cwyd/shared";

export interface AnswerDraft {
  stage: AnswerStreamStage | null;
  replyText: string | null;
  answer: AnswerResult | null;
  errorMessage: string | null;
}

export const EMPTY_ANSWER_DRAFT: AnswerDraft = {
  stage: null,
  replyText: null,
  answer: null,
  errorMessage: null,
};

/** Folds one stream event into the draft. Text that already arrived is kept if the stream later fails. */
export function applyStreamEvent(draft: AnswerDraft, event: AnswerStreamEvent): AnswerDraft {
  switch (event.type) {
    case "stage":
      return { ...draft, stage: event.stage };
    case "reply":
      return { ...draft, replyText: event.text };
    case "result":
      return { ...draft, answer: event.answer };
    case "error":
      return { ...draft, errorMessage: event.message };
  }
}
