"use client";

import type { ChatSummary } from "@cwyd/shared";
import { useCallback, useEffect, useState } from "react";
import { SessionExpiredError, messageForError } from "../../lib/api/api-error";
import { redirectToSignIn } from "../../lib/api/api-request";
import { listChats } from "./chat-api";

export function useChatList() {
  const [chats, setChats] = useState<ChatSummary[] | null>(null);
  const [listError, setListError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    try {
      setChats(await listChats());
      setListError(null);
    } catch (error) {
      if (error instanceof SessionExpiredError) redirectToSignIn();
      setListError(messageForError(error));
    }
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  return { chats, listError, reload };
}
