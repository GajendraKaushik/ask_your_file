"use client";

import type { ChatSummary } from "@cwyd/shared";
import { useRef, useState, type KeyboardEvent } from "react";
import { Button } from "../../components/ui/Button";
import { PencilIcon, TrashIcon } from "../../components/ui/AppIcons";

interface ChatSidebarProps {
  chats: ChatSummary[] | null;
  listError: string | null;
  activeChatId: string | null;
  onNew: () => void;
  onSelect: (chatId: string) => void;
  onRename: (chatId: string, title: string) => void;
  onDelete: (chat: ChatSummary) => void;
}

export function ChatSidebar({
  chats,
  listError,
  activeChatId,
  onNew,
  onSelect,
  onRename,
  onDelete,
}: ChatSidebarProps) {
  return (
    <nav
      aria-label="Conversations"
      className="flex min-w-0 flex-col gap-2 rounded-xl bg-slate-100 p-3"
    >
      <Button
        id="new-chat-button"
        variant="secondary"
        onClick={onNew}
        className="w-full border-brand-600 text-brand-700 hover:bg-brand-50"
      >
        New chat
      </Button>
      {listError && (
        <p role="alert" className="text-sm text-red-800">
          {listError}
        </p>
      )}
      {chats === null && !listError && (
        <p className="text-sm text-slate-500">Loading conversations…</p>
      )}
      {chats?.length === 0 && (
        <p className="text-sm text-slate-500">Your conversations will appear here.</p>
      )}
      <ul className="flex max-h-[40vh] flex-col gap-1 overflow-y-auto md:max-h-none">
        {chats?.map((chat) => (
          <ChatRow
            key={chat.id}
            chat={chat}
            isActive={chat.id === activeChatId}
            onSelect={() => onSelect(chat.id)}
            onRename={(title) => onRename(chat.id, title)}
            onDelete={() => onDelete(chat)}
          />
        ))}
      </ul>
    </nav>
  );
}

interface ChatRowProps {
  chat: ChatSummary;
  isActive: boolean;
  onSelect: () => void;
  onRename: (title: string) => void;
  onDelete: () => void;
}

function ChatRow({ chat, isActive, onSelect, onRename, onDelete }: ChatRowProps) {
  const [draftTitle, setDraftTitle] = useState<string | null>(null);
  /** A rename ends once, whichever of Enter, Escape or blur comes first; removing the input can fire blur too. */
  const isRenameDoneRef = useRef(true);

  function startRename() {
    isRenameDoneRef.current = false;
    setDraftTitle(chat.title);
  }

  function finishRename(shouldSave: boolean, value: string) {
    if (isRenameDoneRef.current) return;
    isRenameDoneRef.current = true;
    setDraftTitle(null);
    const title = value.trim();
    if (shouldSave && title !== "" && title !== chat.title) onRename(title);
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.nativeEvent.isComposing) return;
    if (event.key === "Enter") finishRename(true, draftTitle ?? "");
    if (event.key === "Escape") finishRename(false, "");
  }

  if (draftTitle !== null) {
    return (
      <li>
        <input
          aria-label={`Rename “${chat.title}”`}
          autoFocus
          value={draftTitle}
          maxLength={120}
          onChange={(event) => setDraftTitle(event.target.value)}
          onKeyDown={handleKeyDown}
          onBlur={() => finishRename(true, draftTitle)}
          className="w-full rounded-lg border border-slate-300 px-2 py-1.5 text-sm"
        />
      </li>
    );
  }

  return (
    <li className="group flex items-center gap-1">
      <button
        type="button"
        onClick={onSelect}
        aria-current={isActive ? "true" : undefined}
        title={chat.title}
        className={`min-w-0 flex-1 truncate rounded-lg px-2 py-1.5 text-left text-sm focus-visible:ring-2 focus-visible:ring-brand-600 focus-visible:outline-none ${isActive ? "bg-brand-50 font-medium text-brand-900" : "text-slate-700 hover:bg-slate-100"}`}
      >
        {chat.title}
      </button>
      <button
        type="button"
        onClick={startRename}
        aria-label={`Rename “${chat.title}”`}
        title="Rename"
        className="rounded p-1.5 text-slate-600 hover:bg-slate-200 focus-visible:ring-2 focus-visible:ring-brand-600 focus-visible:outline-none"
      >
        <PencilIcon />
      </button>
      <button
        type="button"
        onClick={onDelete}
        aria-label={`Delete “${chat.title}”`}
        title="Delete"
        className="rounded p-1.5 text-red-700 hover:bg-red-50 focus-visible:ring-2 focus-visible:ring-brand-600 focus-visible:outline-none"
      >
        <TrashIcon />
      </button>
    </li>
  );
}
