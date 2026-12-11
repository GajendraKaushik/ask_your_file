import type { SupabaseClient } from "@supabase/supabase-js";
import express, { type NextFunction, type Request, type Response } from "express";
import request from "supertest";
import { describe, expect, it, vi } from "vitest";
import { AppError } from "../../core/errors/app-error.js";
import { TEST_USER_ID } from "../../testing/build-test-app.js";
import type { ChatStore } from "./chat-store.js";
import { createChatRouter } from "./chat.routes.js";
import { createFallbackLlmChain } from "../llm/create-fallback-llm-chain.js";
import * as usage from "../usage/usage.repository.js";

vi.mock("../usage/usage.repository.js");

const CHAT_ID = "e1000000-0000-4000-8000-000000000001";

function storeWith(chat: { id: string; title: string } | null): ChatStore {
  return {
    findChat: async () => chat,
    findLatestUserQuestion: async () => undefined,
    insertMessages: async () => undefined,
    fetchVersionLabels: async () => new Map(),
  };
}

function appWith(store: ChatStore) {
  const app = express();
  app.use(express.json());
  app.use((incoming: Request, _response: Response, next: NextFunction) => {
    incoming.auth = { userId: TEST_USER_ID, accessToken: "token" };
    incoming.requestId = "req-1";
    next();
  });
  app.use(
    createChatRouter({
      createUserDbClient: () => ({}) as SupabaseClient,
      createStore: () => store,
      chain: createFallbackLlmChain([]),
      retrieve: vi.fn(async () => {
        throw new Error("no retrieval expected");
      }),
      logger: { warn: vi.fn() },
    }),
  );
  app.use((error: unknown, _request: Request, response: Response, _next: NextFunction) => {
    const appError = error instanceof AppError ? error : undefined;
    response.status(appError?.httpStatus ?? 500).json({ code: appError?.code ?? "INTERNAL_ERROR" });
  });
  return app;
}

describe("POST /chats/:chatId/messages", () => {
  it("streams a greeting reply as server-sent events", async () => {
    const response = await request(appWith(storeWith({ id: CHAT_ID, title: "New chat" })))
      .post(`/chats/${CHAT_ID}/messages`)
      .send({ question: "hello" });
    expect(response.status).toBe(200);
    expect(response.headers["content-type"]).toContain("text/event-stream");
    expect(response.text).toContain('data: {"type":"reply"');
  });

  it("returns a normal 404 when the chat does not exist or is not the user's", async () => {
    const response = await request(appWith(storeWith(null)))
      .post(`/chats/${CHAT_ID}/messages`)
      .send({ question: "hello" });
    expect(response.status).toBe(404);
    expect(response.body).toEqual({ code: "CHAT_NOT_FOUND" });
  });

  it("treats a malformed chat id as not found", async () => {
    const response = await request(appWith(storeWith(null)))
      .post("/chats/not-a-uuid/messages")
      .send({ question: "hi" });
    expect(response.body).toEqual({ code: "CHAT_NOT_FOUND" });
  });

  it("rejects an empty question before opening a stream", async () => {
    const response = await request(appWith(storeWith({ id: CHAT_ID, title: "New chat" })))
      .post(`/chats/${CHAT_ID}/messages`)
      .send({ question: "   " });
    expect(response.status).toBe(400);
    expect(response.body).toEqual({ code: "VALIDATION_FAILED" });
  });
});

describe("POST /chats/:chatId/messages daily question limit", () => {
  it("returns 429 for a document question once today's limit is reached", async () => {
    vi.mocked(usage.consumeUserQuota).mockRejectedValue(new AppError("QUOTA_EXCEEDED"));
    const response = await request(appWith(storeWith({ id: CHAT_ID, title: "New chat" })))
      .post(`/chats/${CHAT_ID}/messages`)
      .send({ question: "What is the refund window?" });
    expect(response.status).toBe(429);
    expect(response.body).toEqual({ code: "QUOTA_EXCEEDED" });
  });

  it("does not count a greeting against the limit", async () => {
    vi.mocked(usage.consumeUserQuota).mockClear();
    await request(appWith(storeWith({ id: CHAT_ID, title: "New chat" })))
      .post(`/chats/${CHAT_ID}/messages`)
      .send({ question: "hello" });
    expect(usage.consumeUserQuota).not.toHaveBeenCalled();
  });
});
