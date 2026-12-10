import { z } from "zod";
import { ERROR_CODES } from "./errors.js";
import { MAX_DOCUMENTS_PER_USER, MAX_QUESTION_LENGTH } from "./limits.js";

export const ANSWER_STATES = ["answered", "partial", "conflicting", "not_found"] as const;

export type AnswerState = (typeof ANSWER_STATES)[number];

/** Page-relative box (0–1 on each axis, origin at the top-left corner) so it scales with zoom. */
export const highlightBoxSchema = z.object({
  pageNumber: z.number().int().positive(),
  x: z.number().min(0).max(1),
  y: z.number().min(0).max(1),
  width: z.number().min(0).max(1),
  height: z.number().min(0).max(1),
});

export type HighlightBox = z.infer<typeof highlightBoxSchema>;

const sourceReferenceSchema = z.object({
  chunkId: z.uuid(),
  documentId: z.uuid(),
  documentTitle: z.string(),
  versionNumber: z.number().int().positive(),
  pageNumber: z.number().int().positive(),
});

export const verifiedClaimSchema = sourceReferenceSchema.extend({
  text: z.string().trim().min(1),
  quote: z.string().trim().min(1),
  highlightBoxes: z.array(highlightBoxSchema),
});

export type VerifiedClaim = z.infer<typeof verifiedClaimSchema>;

export const passagePreviewSchema = sourceReferenceSchema.extend({
  excerpt: z.string(),
});

export type PassagePreview = z.infer<typeof passagePreviewSchema>;

export const retrievalTraceSchema = z.object({
  documentsSearched: z.number().int().nonnegative(),
  passagesFound: z.number().int().nonnegative(),
  passagesReranked: z.number().int().nonnegative(),
  passagesKept: z.number().int().nonnegative(),
  quotesVerified: z.number().int().nonnegative(),
  quotesRejected: z.number().int().nonnegative(),
});

export type RetrievalTrace = z.infer<typeof retrievalTraceSchema>;

const answerBaseSchema = z.object({
  summary: z.string().trim().min(1),
  trace: retrievalTraceSchema,
});

const claimListSchema = z.array(verifiedClaimSchema);

export const answerResultSchema = z.discriminatedUnion("state", [
  answerBaseSchema.extend({
    state: z.literal("answered"),
    claims: claimListSchema.min(1),
  }),
  answerBaseSchema.extend({
    state: z.literal("partial"),
    claims: claimListSchema.min(1),
    missingAspects: z.string().trim().min(1),
  }),
  answerBaseSchema.extend({
    state: z.literal("conflicting"),
    claims: claimListSchema.min(2),
  }),
  answerBaseSchema.extend({
    state: z.literal("not_found"),
    claims: claimListSchema.max(0),
    closestPassages: z.array(passagePreviewSchema),
  }),
]);

export type AnswerResult = z.infer<typeof answerResultSchema>;

export const askQuestionRequestSchema = z.object({
  question: z.string().trim().min(1).max(MAX_QUESTION_LENGTH),
  documentIds: z.array(z.uuid()).max(MAX_DOCUMENTS_PER_USER).optional(),
});

export type AskQuestionRequest = z.infer<typeof askQuestionRequestSchema>;

export const ANSWER_STREAM_STAGES = ["searching", "reading", "verifying"] as const;

export type AnswerStreamStage = (typeof ANSWER_STREAM_STAGES)[number];

export const answerStreamEventSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("stage"), stage: z.enum(ANSWER_STREAM_STAGES) }),
  z.object({ type: z.literal("result"), messageId: z.uuid(), answer: answerResultSchema }),
  z.object({ type: z.literal("reply"), messageId: z.uuid(), text: z.string() }),
  z.object({ type: z.literal("error"), code: z.enum(ERROR_CODES), message: z.string() }),
]);

export type AnswerStreamEvent = z.infer<typeof answerStreamEventSchema>;
