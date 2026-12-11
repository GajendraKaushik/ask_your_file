import {
  renameChatRequestSchema,
  type ChatListResponse,
  type ChatMessagesResponse,
} from "@cwyd/shared";
import { Router } from "express";
import { AppError } from "../../core/errors/app-error.js";
import type { UserScopedDbClientFactory } from "../../core/supabase/create-user-scoped-db-client-factory.js";
import { getAuthContext } from "../auth/require-auth.js";
import { parseChatId } from "./parse-chat-id.js";
import {
  createChat,
  deleteChat,
  listChats,
  listMessages,
  renameChat,
} from "./chat-history.repository.js";
import { createChatStore } from "./chat-store.js";

/** Conversation list, creation, renaming, deletion and history. Answering lives in chat.routes.ts. */
export function createChatHistoryRouter(createUserDbClient: UserScopedDbClientFactory): Router {
  const router = Router();

  router.get("/chats", async (request, response) => {
    const db = createUserDbClient(getAuthContext(request).accessToken);
    const body: ChatListResponse = { chats: await listChats(db) };
    response.json(body);
  });

  router.post("/chats", async (request, response) => {
    const db = createUserDbClient(getAuthContext(request).accessToken);
    response.status(201).json(await createChat(db));
  });

  router.patch("/chats/:chatId", async (request, response) => {
    const chatId = parseChatId(request.params.chatId as string);
    const body = renameChatRequestSchema.safeParse(request.body);
    if (!body.success) throw new AppError("VALIDATION_FAILED");
    const db = createUserDbClient(getAuthContext(request).accessToken);
    response.json(await renameChat(db, chatId, body.data.title));
  });

  router.delete("/chats/:chatId", async (request, response) => {
    const chatId = parseChatId(request.params.chatId as string);
    const db = createUserDbClient(getAuthContext(request).accessToken);
    await deleteChat(db, chatId);
    response.status(204).end();
  });

  router.get("/chats/:chatId/messages", async (request, response) => {
    const chatId = parseChatId(request.params.chatId as string);
    const db = createUserDbClient(getAuthContext(request).accessToken);
    if (!(await createChatStore(db).findChat(chatId))) throw new AppError("CHAT_NOT_FOUND");
    const body: ChatMessagesResponse = { messages: await listMessages(db, chatId) };
    response.json(body);
  });

  return router;
}
