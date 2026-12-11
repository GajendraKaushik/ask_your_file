import { z } from "zod";
import { AppError } from "../../core/errors/app-error.js";

const chatIdSchema = z.uuid();

/** Ids that aren't UUIDs can't exist, so they are reported as "not found", never as 400. */
export function parseChatId(rawChatId: string): string {
  const parsed = chatIdSchema.safeParse(rawChatId);
  if (!parsed.success) throw new AppError("CHAT_NOT_FOUND");
  return parsed.data;
}
