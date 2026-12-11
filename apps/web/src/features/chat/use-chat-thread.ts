"use client";

import type { ChatMessage } from "@cwyd/shared";
import { useCallback, useRef, useState } from "react";
import { SessionExpiredError, messageForError } from "../../lib/api/api-error";
import { redirectToSignIn } from "../../lib/api/api-request";
import { applyStreamEvent, EMPTY_ANSWER_DRAFT, type AnswerDraft } from "./apply-stream-event";
import { createChat, listMessages, openAnswerStream, renameChat } from "./chat-api";
import { readAnswerStream } from "./read-answer-stream";

/** Conversations are titled from the first question, cut to this many characters. */
const TITLE_FROM_QUESTION_LENGTH = 60;

export interface PendingAnswer {
  question: string;
  documentIds: string[] | undefined;
  draft: AnswerDraft;
  isFailed: boolean;
}

interface ChatThreadState {
  activeChatId: string | null;
  messages: ChatMessage[];
  pending: PendingAnswer | null;
  isStreaming: boolean;
  historyError: string | null;
  selectChat: (chatId: string | null) => void;
  send: (question: string, documentIds: string[] | undefined) => void;
  retry: () => void;
}

/**
 * Owns one conversation: its saved history, the answer being streamed, and the retry after a failure.
 * Selecting another conversation cancels the stream in progress; the server then stops its model call.
 */
export function useChatThread(onChatsChanged: () => void): ChatThreadState {
  const [activeChatId, setActiveChatId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [pending, setPending] = useState<PendingAnswer | null>(null);
  const [isStreaming, setIsStreaming] = useState(false);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const activeChatIdRef = useRef<string | null>(null);
  const isStreamingRef = useRef(false);
  const abortRef = useRef<AbortController | null>(null);

  const loadHistory = useCallback(async (chatId: string) => {
    try {
      const loaded = await listMessages(chatId);
      if (activeChatIdRef.current !== chatId) return;
      setMessages(loaded);
      setHistoryError(null);
    } catch (error) {
      if (error instanceof SessionExpiredError) redirectToSignIn();
      if (activeChatIdRef.current === chatId) setHistoryError(messageForError(error));
    }
  }, []);

  const selectChat = useCallback(
    (chatId: string | null) => {
      abortRef.current?.abort();
      activeChatIdRef.current = chatId;
      setActiveChatId(chatId);
      setPending(null);
      setMessages([]);
      setHistoryError(null);
      if (chatId) void loadHistory(chatId);
    },
    [loadHistory],
  );

  /** The first question creates its conversation; a rename failure is not worth blocking the answer for. */
  const ensureChatId = useCallback(
    async (question: string): Promise<string> => {
      const existingId = activeChatIdRef.current;
      if (existingId) return existingId;
      const chat = await createChat();
      await renameChat(chat.id, question.slice(0, TITLE_FROM_QUESTION_LENGTH)).catch(
        () => undefined,
      );
      activeChatIdRef.current = chat.id;
      setActiveChatId(chat.id);
      onChatsChanged();
      return chat.id;
    },
    [onChatsChanged],
  );

  const runAnswer = useCallback(
    async (question: string, documentIds: string[] | undefined) => {
      const controller = new AbortController();
      abortRef.current = controller;
      isStreamingRef.current = true;
      setIsStreaming(true);
      setPending({ question, documentIds, draft: EMPTY_ANSWER_DRAFT, isFailed: false });
      let draft = EMPTY_ANSWER_DRAFT;
      try {
        const chatId = await ensureChatId(question);
        const stream = await openAnswerStream(
          chatId,
          documentIds ? { question, documentIds } : { question },
          controller.signal,
        );
        await readAnswerStream(stream, (event) => {
          draft = applyStreamEvent(draft, event);
          setPending((current) => current && { ...current, draft });
        });
        if (draft.errorMessage) {
          setPending((current) => current && { ...current, isFailed: true });
          return;
        }
        await loadHistory(chatId);
        setPending(null);
        onChatsChanged();
      } catch (error) {
        if (controller.signal.aborted) return;
        if (error instanceof SessionExpiredError) return redirectToSignIn();
        setPending(
          (current) =>
            current && {
              ...current,
              isFailed: true,
              draft: { ...current.draft, errorMessage: messageForError(error) },
            },
        );
      } finally {
        if (abortRef.current === controller) abortRef.current = null;
        isStreamingRef.current = false;
        setIsStreaming(false);
      }
    },
    [ensureChatId, loadHistory, onChatsChanged],
  );

  const send = useCallback(
    (question: string, documentIds: string[] | undefined) => {
      const trimmed = question.trim();
      if (isStreamingRef.current || trimmed === "") return;
      void runAnswer(trimmed, documentIds);
    },
    [runAnswer],
  );

  const retry = useCallback(() => {
    if (!pending || isStreamingRef.current) return;
    void runAnswer(pending.question, pending.documentIds);
  }, [pending, runAnswer]);

  return { activeChatId, messages, pending, isStreaming, historyError, selectChat, send, retry };
}
