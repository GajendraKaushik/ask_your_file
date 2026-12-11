import {
  chatMessageSchema,
  chatSummarySchema,
  type ChatMessage,
  type ChatSummary,
} from "@cwyd/shared";
import type { SupabaseClient } from "@supabase/supabase-js";
import { AppError } from "../../core/errors/app-error.js";
import { throwIfDatabaseFailed } from "../../core/supabase/throw-if-database-failed.js";

const CHAT_COLUMNS = "id, title, created_at";

function toChatSummary(row: { id: string; title: string; created_at: string }): ChatSummary {
  return chatSummarySchema.parse({ id: row.id, title: row.title, createdAt: row.created_at });
}

/** Every query runs as the signed-in user, so Row-Level Security decides what is visible. */
export async function listChats(db: SupabaseClient): Promise<ChatSummary[]> {
  const { data, error } = await db
    .from("chats")
    .select(CHAT_COLUMNS)
    .order("created_at", { ascending: false });
  throwIfDatabaseFailed(error, "list chats");
  return (data ?? []).map(toChatSummary);
}

export async function createChat(db: SupabaseClient): Promise<ChatSummary> {
  const { data, error } = await db.from("chats").insert({}).select(CHAT_COLUMNS).single();
  throwIfDatabaseFailed(error, "create chat");
  if (!data)
    throw new AppError("INTERNAL_ERROR", { internalDetail: "create chat returned no row" });
  return toChatSummary(data);
}

export async function renameChat(
  db: SupabaseClient,
  chatId: string,
  title: string,
): Promise<ChatSummary> {
  const { data, error } = await db
    .from("chats")
    .update({ title })
    .eq("id", chatId)
    .select(CHAT_COLUMNS)
    .maybeSingle();
  throwIfDatabaseFailed(error, "rename chat");
  if (!data) throw new AppError("CHAT_NOT_FOUND");
  return toChatSummary(data);
}

export async function deleteChat(db: SupabaseClient, chatId: string): Promise<void> {
  const { data, error } = await db
    .from("chats")
    .delete()
    .eq("id", chatId)
    .select("id")
    .maybeSingle();
  throwIfDatabaseFailed(error, "delete chat");
  if (!data) throw new AppError("CHAT_NOT_FOUND");
}

/**
 * The question and its answer are saved in one insert and share a timestamp, so the role order
 * breaks the tie: "user" sorts before "assistant" in descending order, putting the question first.
 */
export async function listMessages(db: SupabaseClient, chatId: string): Promise<ChatMessage[]> {
  const { data, error } = await db
    .from("messages")
    .select("id, role, content, answer, created_at")
    .eq("chat_id", chatId)
    .order("created_at", { ascending: true })
    .order("role", { ascending: false });
  throwIfDatabaseFailed(error, "list messages");
  return (data ?? []).map((row) =>
    chatMessageSchema.parse({
      id: row.id,
      role: row.role,
      content: row.content,
      answer: row.answer,
      createdAt: row.created_at,
    }),
  );
}
