import {
  chatListResponseSchema,
  chatMessagesResponseSchema,
  chatSummarySchema,
  type AskQuestionRequest,
  type ChatMessage,
  type ChatSummary,
} from "@cwyd/shared";
import { ApiUnreachableError } from "../../lib/api/api-error";
import { apiRequest } from "../../lib/api/api-request";
import { throwIfResponseFailed } from "../../lib/api/throw-if-response-failed";

export async function listChats(): Promise<ChatSummary[]> {
  const response = await sendJson("/chats", "GET");
  await throwIfResponseFailed(response);
  return chatListResponseSchema.parse(await response.json()).chats;
}

export async function createChat(): Promise<ChatSummary> {
  const response = await sendJson("/chats", "POST");
  await throwIfResponseFailed(response);
  return chatSummarySchema.parse(await response.json());
}

export async function renameChat(chatId: string, title: string): Promise<void> {
  const response = await sendJson(`/chats/${chatId}`, "PATCH", { title });
  await throwIfResponseFailed(response);
}

export async function deleteChat(chatId: string): Promise<void> {
  const response = await sendJson(`/chats/${chatId}`, "DELETE");
  await throwIfResponseFailed(response);
}

export async function listMessages(chatId: string): Promise<ChatMessage[]> {
  const response = await sendJson(`/chats/${chatId}/messages`, "GET");
  await throwIfResponseFailed(response);
  return chatMessagesResponseSchema.parse(await response.json()).messages;
}

/** Opens the answer stream. Failures before the first byte are thrown here; the caller reads the body. */
export async function openAnswerStream(
  chatId: string,
  request: AskQuestionRequest,
  signal: AbortSignal,
): Promise<ReadableStream<Uint8Array>> {
  const response = await apiRequest(`/chats/${chatId}/messages`, {
    method: "POST",
    headers: { "content-type": "application/json", accept: "text/event-stream" },
    body: JSON.stringify(request),
    signal,
  });
  await throwIfResponseFailed(response);
  if (!response.body) throw new ApiUnreachableError();
  return response.body;
}

function sendJson(path: string, method: string, body?: unknown): Promise<Response> {
  return apiRequest(path, {
    method,
    headers: body === undefined ? undefined : { "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}
