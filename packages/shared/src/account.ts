import { z } from "zod";
import { deletionVerificationFields } from "./deletion-verification-fields.js";

/** What deleting an account removed, and what the check after the last attempt still found. */
export const accountDeletionReceiptSchema = z.object({
  removedDocumentCount: z.number().int().nonnegative(),
  removedChatCount: z.number().int().nonnegative(),
  ...deletionVerificationFields,
});

export type AccountDeletionReceipt = z.infer<typeof accountDeletionReceiptSchema>;
