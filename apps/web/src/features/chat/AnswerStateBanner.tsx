import type { AnswerState } from "@cwyd/shared";
import { describeAnswerState, type AnswerTone } from "./describe-answer-state";

const TONE_CLASSES: Record<AnswerTone, string> = {
  success: "border-emerald-200 bg-emerald-50 text-emerald-900",
  warning: "border-amber-200 bg-amber-50 text-amber-900",
  neutral: "border-slate-200 bg-slate-50 text-slate-800",
};

interface AnswerStateBannerProps {
  state: AnswerState;
  missingAspects?: string;
}

export function AnswerStateBanner({ state, missingAspects }: AnswerStateBannerProps) {
  const copy = describeAnswerState(state);
  return (
    <div className={`rounded-lg border px-3 py-2 text-sm ${TONE_CLASSES[copy.tone]}`}>
      <p className="font-semibold">{copy.title}</p>
      <p className="mt-0.5">{copy.body}</p>
      {state === "partial" && missingAspects && (
        <p className="mt-1 font-medium">Not found: {missingAspects}</p>
      )}
    </div>
  );
}
