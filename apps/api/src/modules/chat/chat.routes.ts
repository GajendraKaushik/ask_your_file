import {
  askQuestionRequestSchema,
  ERROR_MESSAGES,
  type AnswerStreamEvent,
  type ErrorCode,
} from "@cwyd/shared";
import type { SupabaseClient } from "@supabase/supabase-js";
import { Router, type Response } from "express";
import type { Logger } from "pino";
import { z } from "zod";
import { AppError } from "../../core/errors/app-error.js";
import type { UserScopedDbClientFactory } from "../../core/supabase/create-user-scoped-db-client-factory.js";
import { getAuthContext } from "../auth/require-auth.js";
import {
  answerQuestion,
  type AnsweringDependencies,
  type RetrieveEvidence,
} from "./answer-question.service.js";
import { createChatStore, type ChatStore } from "./chat-store.js";
import type { LlmChain } from "../llm/create-fallback-llm-chain.js";

const chatIdSchema = z.uuid();

interface ChatRouterOptions {
  createUserDbClient: UserScopedDbClientFactory;
  createStore?: (db: SupabaseClient) => ChatStore;
  chain: LlmChain;
  retrieve: RetrieveEvidence;
  logger: Pick<Logger, "warn">;
}

/** Ids that aren't UUIDs can't exist, so they are reported as "not found", never as 400. */
function parseChatId(rawChatId: string): string {
  const parsed = chatIdSchema.safeParse(rawChatId);
  if (!parsed.success) throw new AppError("CHAT_NOT_FOUND");
  return parsed.data;
}

/**
 * POST /chats/:chatId/messages answers a question as a server-sent event stream. The chat is checked
 * before the stream opens, so a missing chat gets a normal 404. A client that disconnects aborts the
 * model call, so no quota is spent on an answer nobody will read.
 */
export function createChatRouter(options: ChatRouterOptions): Router {
  const router = Router();
  const createStore = options.createStore ?? createChatStore;

  router.post("/chats/:chatId/messages", async (request, response) => {
    const chatId = parseChatId(request.params.chatId as string);
    const body = askQuestionRequestSchema.safeParse(request.body);
    if (!body.success) throw new AppError("VALIDATION_FAILED");
    const db = options.createUserDbClient(getAuthContext(request).accessToken);
    const store = createStore(db);
    if (!(await store.findChat(chatId))) throw new AppError("CHAT_NOT_FOUND");

    const abort = new AbortController();
    response.on("close", () => {
      if (!response.writableEnded) abort.abort();
    });
    const deps: AnsweringDependencies = {
      db,
      store,
      chain: options.chain,
      retrieve: options.retrieve,
      logger: options.logger,
    };
    const events = answerQuestion(
      deps,
      { chatId, question: body.data.question, documentIds: body.data.documentIds ?? null },
      abort.signal,
    );
    await streamEvents(response, events, request.requestId, abort.signal, options.logger);
  });

  return router;
}

async function streamEvents(
  response: Response,
  events: AsyncIterable<AnswerStreamEvent>,
  requestId: string,
  signal: AbortSignal,
  logger: Pick<Logger, "warn">,
): Promise<void> {
  response.status(200).set({
    "content-type": "text/event-stream",
    "cache-control": "no-cache",
    connection: "keep-alive",
  });
  response.flushHeaders();
  try {
    for await (const event of events) writeEvent(response, event);
  } catch (error) {
    if (signal.aborted) return;
    const code: ErrorCode = error instanceof AppError ? error.code : "INTERNAL_ERROR";
    logger.warn({ requestId, code }, "answer failed");
    writeEvent(response, { type: "error", code, message: ERROR_MESSAGES[code], requestId });
  } finally {
    response.end();
  }
}

function writeEvent(response: Response, event: AnswerStreamEvent): void {
  response.write(`data: ${JSON.stringify(event)}\n\n`);
}
