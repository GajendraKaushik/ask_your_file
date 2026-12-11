import { z } from "zod";

/** Today's question and upload counts against their daily limits, and when the counts reset. */
export const usageQuotaSchema = z.object({
  questionsUsed: z.number().int().nonnegative(),
  questionsLimit: z.number().int().positive(),
  uploadsUsed: z.number().int().nonnegative(),
  uploadsLimit: z.number().int().positive(),
  resetsAt: z.iso.datetime(),
});

export type UsageQuota = z.infer<typeof usageQuotaSchema>;
