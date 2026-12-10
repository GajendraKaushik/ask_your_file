import { z } from "zod";
import { answerResultSchema } from "./answers.js";
import { isoTimestampSchema } from "./primitives.js";

export const chatSummarySchema = z.object({
  id: z.uuid(),
  title: z.string(),
  createdAt: isoTimestampSchema,
});

export type ChatSummary = z.infer<typeof chatSummarySchema>;

export const chatListResponseSchema = z.object({
  chats: z.array(chatSummarySchema),
});

export const MESSAGE_ROLES = ["user", "assistant"] as const;

export const chatMessageSchema = z.object({
  id: z.uuid(),
  role: z.enum(MESSAGE_ROLES),
  content: z.string(),
  answer: answerResultSchema.nullable(),
  createdAt: isoTimestampSchema,
});

export type ChatMessage = z.infer<typeof chatMessageSchema>;

export const chatMessagesResponseSchema = z.object({
  messages: z.array(chatMessageSchema),
});

export const renameChatRequestSchema = z.object({
  title: z.string().trim().min(1).max(120),
});
