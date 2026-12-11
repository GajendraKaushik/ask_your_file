import type { AnswerState } from "@cwyd/shared";

export type AnswerTone = "success" | "warning" | "neutral";

interface AnswerStateCopy {
  tone: AnswerTone;
  title: string;
  body: string;
}

const COPY_BY_STATE: Record<AnswerState, AnswerStateCopy> = {
  answered: {
    tone: "success",
    title: "Answered from your documents",
    body: "Every statement below is backed by a quote from your files.",
  },
  partial: {
    tone: "warning",
    title: "Only part of this is in your documents",
    body: "The answer covers what the documents say. The missing part is listed below.",
  },
  conflicting: {
    tone: "warning",
    title: "Your documents disagree",
    body: "Two or more documents say different things. Each source is shown.",
  },
  not_found: {
    tone: "neutral",
    title: "Your documents don't contain this answer",
    body: "Try rephrasing the question, or upload the document that should cover it.",
  },
};

export function describeAnswerState(state: AnswerState): AnswerStateCopy {
  return COPY_BY_STATE[state];
}
