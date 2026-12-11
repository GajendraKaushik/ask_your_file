import type { SupabaseClient } from "@supabase/supabase-js";
import type { AnswerResult, MessageRole } from "@cwyd/shared";
import { AppError } from "../../core/errors/app-error.js";
import { throwIfDatabaseFailed } from "../../core/supabase/throw-if-database-failed.js";

export interface ChatRecord {
  id: string;
  title: string;
}

export interface VersionLabel {
  documentTitle: string;
  versionNumber: number;
}

export interface NewMessage {
  chatId: string;
  role: MessageRole;
  content: string;
  answer: AnswerResult | null;
  citedDocumentIds: string[];
}

/** Every query runs as the signed-in user, so Row-Level Security keeps other users' chats out. */
export interface ChatStore {
  findChat(chatId: string): Promise<ChatRecord | null>;
  findLatestUserQuestion(chatId: string): Promise<string | undefined>;
  insertMessage(message: NewMessage): Promise<string>;
  fetchVersionLabels(versionIds: string[]): Promise<Map<string, VersionLabel>>;
}

export function createChatStore(db: SupabaseClient): ChatStore {
  return {
    async findChat(chatId) {
      const { data, error } = await db
        .from("chats")
        .select("id, title")
        .eq("id", chatId)
        .maybeSingle();
      throwIfDatabaseFailed(error, "find chat");
      return data ?? null;
    },
    async findLatestUserQuestion(chatId) {
      const { data, error } = await db
        .from("messages")
        .select("content")
        .eq("chat_id", chatId)
        .eq("role", "user")
        .order("created_at", { ascending: false })
        .limit(1);
      throwIfDatabaseFailed(error, "find previous question");
      return data?.[0]?.content;
    },
    async insertMessage(message) {
      const { data, error } = await db
        .from("messages")
        .insert({
          chat_id: message.chatId,
          role: message.role,
          content: message.content,
          answer: message.answer,
          cited_document_ids: message.citedDocumentIds,
        })
        .select("id")
        .single();
      throwIfDatabaseFailed(error, "insert message");
      if (!data) throw new AppError("INTERNAL_ERROR", { internalDetail: "insert returned no row" });
      return data.id;
    },
    async fetchVersionLabels(versionIds) {
      const labels = new Map<string, VersionLabel>();
      if (versionIds.length === 0) return labels;
      const { data, error } = await db
        .from("document_versions")
        .select("id, version_number, document:documents(title)")
        .in("id", [...new Set(versionIds)]);
      throwIfDatabaseFailed(error, "fetch version labels");
      for (const row of data ?? []) {
        const document = row.document as unknown as { title: string } | null;
        labels.set(row.id, {
          documentTitle: document?.title ?? "",
          versionNumber: row.version_number,
        });
      }
      return labels;
    },
  };
}
