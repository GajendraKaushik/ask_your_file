import { z } from "zod";
import { isoTimestampSchema } from "./iso-timestamp-schema.js";

/** What every deletion receipt says about its own check: what was still found, after how many tries, and when. */
export const deletionVerificationFields = {
  removedFileCount: z.number().int().nonnegative(),
  remainingReferenceCount: z.number().int().nonnegative(),
  attempts: z.number().int().positive(),
  verifiedAt: isoTimestampSchema,
};
