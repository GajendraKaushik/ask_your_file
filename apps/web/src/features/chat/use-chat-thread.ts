"use client";

import type { ChatMessage } from "@cwyd/shared";
import { useCallback, useRef, useState } from "react";
import { SessionExpiredError, messageForError } from "../../lib/api/api-error";
import { redirectToSignIn } from "../../lib/api/api-request";
import { applyStreamEvent, EMPTY_ANSWER_DRAFT, type AnswerDraft } from "./apply-stream-event";
import { createChat, deleteChat, listMessages, openAnswerStream, renameChat } from "./chat-api";
import { readAnswerStream } from "./read-answer-stream";
import { announceUsageChanged } from "../usage/usage-events";

/** Conversations are titled from the first question, cut to this many characters. */
const TITLE_FROM_QUESTION_LENGTH = 60;
const INTERRUPTED_MESSAGE = "The answer stopped before it finished. Try again.";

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
  isLoadingHistory: boolean;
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
  const [isLoadingHistory, setIsLoadingHistory] = useState(false);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const activeChatIdRef = useRef<string | null>(null);
  const isStreamingRef = useRef(false);
  const abortRef = useRef<AbortController | null>(null);
  /** Counts selections, so a run that started before a selection knows it is stale. */
  const selectionRef = useRef(0);

  const loadHistory = useCallback(async (chatId: string): Promise<boolean> => {
    try {
      const loaded = await listMessages(chatId);
      if (activeChatIdRef.current !== chatId) return false;
      setMessages(loaded);
      setHistoryError(null);
      return true;
    } catch (error) {
      if (error instanceof SessionExpiredError) redirectToSignIn();
      if (activeChatIdRef.current === chatId) setHistoryError(messageForError(error));
      return false;
    } finally {
      if (activeChatIdRef.current === chatId) setIsLoadingHistory(false);
    }
  }, []);

  const selectChat = useCallback(
    (chatId: string | null) => {
      selectionRef.current += 1;
      abortRef.current?.abort();
      activeChatIdRef.current = chatId;
      setActiveChatId(chatId);
      setPending(null);
      setMessages([]);
      setHistoryError(null);
      setIsLoadingHistory(chatId !== null);
      if (chatId) void loadHistory(chatId);
    },
    [loadHistory],
  );

  /** Creates the conversation for a first question. If the user has moved on, the new chat is left unselected. */
  const ensureChatId = useCallback(
    async (question: string, selection: number): Promise<string> => {
      const existingId = activeChatIdRef.current;
      if (existingId) return existingId;
      const chat = await createChat();
      if (selection !== selectionRef.current) {
        await deleteChat(chat.id).catch(() => undefined);
        onChatsChanged();
        return chat.id;
      }
      await renameChat(
        chat.id,
        Array.from(question).slice(0, TITLE_FROM_QUESTION_LENGTH).join(""),
      ).catch((error: unknown) => {
        if (error instanceof SessionExpiredError) throw error;
      });
      activeChatIdRef.current = chat.id;
      setActiveChatId(chat.id);
      onChatsChanged();
      return chat.id;
    },
    [onChatsChanged],
  );

  /** Removes a conversation a failed first question created, but only when nothing was saved to it. */
  const discardIfEmpty = useCallback(
    async (chatId: string, selection: number) => {
      if (selection !== selectionRef.current) return;
      const saved = await listMessages(chatId).catch(() => null);
      if (saved === null || saved.length > 0) return;
      await deleteChat(chatId).catch(() => undefined);
      activeChatIdRef.current = null;
      setActiveChatId(null);
      onChatsChanged();
    },
    [onChatsChanged],
  );

  const runAnswer = useCallback(
    async (question: string, documentIds: string[] | undefined) => {
      const controller = new AbortController();
      abortRef.current = controller;
      const selection = selectionRef.current;
      const startedWithoutChat = activeChatIdRef.current === null;
      isStreamingRef.current = true;
      setIsStreaming(true);
      setPending({ question, documentIds, draft: EMPTY_ANSWER_DRAFT, isFailed: false });
      const markFailed = (errorMessage: string) =>
        setPending(
          (current) =>
            current && { ...current, isFailed: true, draft: { ...current.draft, errorMessage } },
        );
      let draft = EMPTY_ANSWER_DRAFT;
      let chatId: string | null = null;
      try {
        chatId = await ensureChatId(question, selection);
        const stream = await openAnswerStream(
          chatId,
          documentIds ? { question, documentIds } : { question },
          controller.signal,
        );
        await readAnswerStream(stream, (event) => {
          draft = applyStreamEvent(draft, event);
          setPending((current) => current && { ...current, draft });
        });
        if (draft.errorMessage) return markFailed(draft.errorMessage);
        if (draft.answer === null && draft.replyText === null)
          return markFailed(INTERRUPTED_MESSAGE);
        if (await loadHistory(chatId)) setPending(null);
        onChatsChanged();
      } catch (error) {
        if (controller.signal.aborted) return;
        if (error instanceof SessionExpiredError) return redirectToSignIn();
        markFailed(messageForError(error));
        if (startedWithoutChat && chatId) await discardIfEmpty(chatId, selection);
      } finally {
        if (abortRef.current === controller) abortRef.current = null;
        isStreamingRef.current = false;
        setIsStreaming(false);
        announceUsageChanged();
      }
    },
    [discardIfEmpty, ensureChatId, loadHistory, onChatsChanged],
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

  return {
    activeChatId,
    messages,
    pending,
    isStreaming,
    isLoadingHistory,
    historyError,
    selectChat,
    send,
    retry,
  };
}
