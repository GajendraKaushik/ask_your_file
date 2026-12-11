"use client";

import { MAX_QUESTION_LENGTH } from "@cwyd/shared";
import { useState, type KeyboardEvent } from "react";
import { Button } from "../../components/ui/Button";

const COUNTER_SHOWN_FROM = Math.floor(MAX_QUESTION_LENGTH * 0.8);

interface MessageComposerProps {
  /** An answer is streaming. The field stays focused but read-only, so keyboard users keep their place. */
  isBusy: boolean;
  /** No searchable document exists yet, so nothing can be asked. */
  isUnavailable: boolean;
  onSend: (question: string) => void;
}

/** Enter sends; Shift+Enter starts a new line. */
export function MessageComposer({ isBusy, isUnavailable, onSend }: MessageComposerProps) {
  const [text, setText] = useState("");
  const remaining = MAX_QUESTION_LENGTH - text.length;
  const canSend = !isBusy && !isUnavailable && text.trim() !== "" && remaining >= 0;

  function submit() {
    if (!canSend) return;
    onSend(text.trim());
    setText("");
  }

  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing) return;
    event.preventDefault();
    submit();
  }

  return (
    <form
      className="flex flex-col gap-2 rounded-xl border border-slate-200 bg-white p-3"
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
    >
      <label htmlFor="chat-question" className="text-sm font-medium text-slate-700">
        Ask about your documents
      </label>
      <textarea
        id="chat-question"
        rows={2}
        value={text}
        disabled={isUnavailable}
        readOnly={isBusy}
        onChange={(event) => setText(event.target.value)}
        onKeyDown={handleKeyDown}
        aria-describedby="chat-question-counter"
        className="resize-none rounded-lg border border-slate-300 px-3 py-2 text-sm focus-visible:ring-2 focus-visible:ring-brand-600 focus-visible:outline-none disabled:bg-slate-100"
      />
      <div className="flex items-center justify-between gap-2">
        <p
          id="chat-question-counter"
          className={`text-xs ${remaining < 0 ? "font-medium text-red-700" : "text-slate-500"}`}
        >
          {remaining <= COUNTER_SHOWN_FROM
            ? remaining < 0
              ? `${-remaining} characters over the limit`
              : `${remaining} characters left`
            : null}
        </p>
        <Button type="submit" disabled={!canSend} isLoading={isBusy}>
          Send
        </Button>
      </div>
    </form>
  );
}
