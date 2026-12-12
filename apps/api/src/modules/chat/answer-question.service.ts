import { randomUUID } from "node:crypto";
import {
  answerResultSchema,
  type AnswerResult,
  type AnswerStreamEvent,
  type PassagePreview,
  type RetrievalTrace,
  type VerifiedClaim,
} from "@cwyd/shared";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Logger } from "pino";
import { PASSAGE_EXCERPT_LENGTH } from "./chat-settings.js";
import type { LlmChain } from "../llm/create-fallback-llm-chain.js";
import type { EvidenceResult, RetrievedPassage } from "../retrieval/retrieve-evidence.js";
import { RERANK_POOL_SIZE } from "../retrieval/retrieval-settings.js";
import {
  buildGroundedPrompt,
  createCanaryToken,
  type CitablePassage,
} from "./build-grounded-prompt.js";
import { buildStandaloneQuestion } from "./build-standalone-question.js";
import { classifyMessageIntent, type MessageIntent } from "./classify-message-intent.js";
import type { ChatStore, NewMessage, VersionLabel } from "./chat-store.js";
import { containsCanary } from "./detect-canary-leak.js";
import { parseModelAnswer, type ModelAnswer } from "./parse-model-answer.js";
import { resolveAnswerState } from "./resolve-answer-state.js";
import { verifyModelClaims } from "./verify-model-claims.js";

type ScriptedIntent = Exclude<MessageIntent, "document_question">;

const SCRIPTED_REPLIES: Record<ScriptedIntent, string> = {
  greeting: "Hi! Ask me a question about the documents you have uploaded.",
  help: "Upload PDF, Word, text or Markdown files, then ask a question. I answer only from your documents and show the passage behind every claim.",
};

const NOT_FOUND_SUMMARY = "Your documents don't contain an answer to this question.";
const OFF_TOPIC_SUMMARY =
  "That question doesn't seem to be about your documents. I can only answer from the files you've uploaded.";
const WITHHELD_SUMMARY =
  "This answer was withheld because it could not be checked against your documents.";

export type RetrieveEvidence = (
  db: SupabaseClient,
  question: string,
  options: { documentIds: string[] | null },
) => Promise<EvidenceResult>;

export interface AnsweringDependencies {
  db: SupabaseClient;
  store: ChatStore;
  chain: LlmChain;
  retrieve: RetrieveEvidence;
  createCanary?: () => string;
  logger: Pick<Logger, "warn">;
}

interface AnswerInput {
  chatId: string;
  question: string;
  documentIds: string[] | null;
}

interface ReadReply {
  answer: ModelAnswer;
  leaked: boolean;
}

/**
 * Answers one question as a sequence of stream events. The text shown to the user is built only from
 * verified claims, and the exchange is stored once, after the answer is final and the client is still there.
 */
export async function* answerQuestion(
  deps: AnsweringDependencies,
  input: AnswerInput,
  signal: AbortSignal,
): AsyncGenerator<AnswerStreamEvent> {
  const intent = classifyMessageIntent(input.question);
  if (intent === "document_question") {
    yield* answerDocumentQuestion(deps, input, signal);
    return;
  }
  const messageId = await persistExchange(
    deps,
    input,
    SCRIPTED_REPLIES[intent as ScriptedIntent],
    null,
    [],
    signal,
  );
  yield { type: "reply", messageId, text: SCRIPTED_REPLIES[intent as ScriptedIntent] };
}

async function* answerDocumentQuestion(
  deps: AnsweringDependencies,
  input: AnswerInput,
  signal: AbortSignal,
): AsyncGenerator<AnswerStreamEvent> {
  yield { type: "stage", stage: "searching" };
  const previous = await deps.store.findLatestUserQuestion(input.chatId);
  const question = buildStandaloneQuestion(input.question, previous);
  const evidence = await deps.retrieve(deps.db, question, { documentIds: input.documentIds });
  signal.throwIfAborted();
  if (evidence.strength === "none") {
    yield await finishWith(deps, input, offTopicAnswer(evidence), signal);
    return;
  }
  yield { type: "stage", stage: "reading" };
  const citable = await toCitablePassages(deps, evidence.passages);
  const canary = (deps.createCanary ?? createCanaryToken)();
  const prompt = buildGroundedPrompt(input.question, citable, canary);
  const reply = await deps.chain.generateStructured({ ...prompt, signal }, (text) =>
    readReply(text, canary),
  );
  yield { type: "stage", stage: "verifying" };
  if (reply.leaked) {
    deps.logger.warn(
      { chatId: input.chatId, event: "canary_leak" },
      "model reply repeated the canary",
    );
    yield await finishWith(deps, input, withheldAnswer(evidence), signal);
    return;
  }
  yield await finishWith(deps, input, verifiedAnswer(reply.answer, citable, evidence), signal);
}

/** The canary is checked on the raw text and on the parsed fields, so an escaped copy cannot slip through. */
function readReply(text: string, canary: string): ReadReply {
  const answer = parseModelAnswer(text);
  const leaked = containsCanary(text, canary) || containsCanary(JSON.stringify(answer), canary);
  return { answer, leaked };
}

async function finishWith(
  deps: AnsweringDependencies,
  input: AnswerInput,
  answer: AnswerResult,
  signal: AbortSignal,
): Promise<AnswerStreamEvent> {
  const citedDocumentIds = [...new Set(answer.claims.map((claim) => claim.documentId))];
  const messageId = await persistExchange(
    deps,
    input,
    answer.summary,
    answer,
    citedDocumentIds,
    signal,
  );
  return { type: "result", messageId, answer };
}

/** Both rows go in one insert, so a failure never leaves a question without its answer. */
async function persistExchange(
  deps: AnsweringDependencies,
  input: AnswerInput,
  assistantText: string,
  answer: AnswerResult | null,
  citedDocumentIds: string[],
  signal: AbortSignal,
): Promise<string> {
  signal.throwIfAborted();
  const assistantId = randomUUID();
  const rows: NewMessage[] = [
    {
      id: randomUUID(),
      chatId: input.chatId,
      role: "user",
      content: input.question,
      answer: null,
      citedDocumentIds: [],
    },
    {
      id: assistantId,
      chatId: input.chatId,
      role: "assistant",
      content: assistantText,
      answer,
      citedDocumentIds,
    },
  ];
  await deps.store.insertMessages(rows);
  return assistantId;
}

async function toCitablePassages(
  deps: AnsweringDependencies,
  passages: RetrievedPassage[],
): Promise<CitablePassage[]> {
  const labels = await deps.store.fetchVersionLabels(passages.map((passage) => passage.versionId));
  return passages.flatMap((passage) => {
    const label = labels.get(passage.versionId);
    return label ? [toCitablePassage(passage, label)] : [];
  });
}

function toCitablePassage(passage: RetrievedPassage, label: VersionLabel): CitablePassage {
  return {
    chunkId: passage.chunkId,
    documentId: passage.documentId,
    documentTitle: label.documentTitle,
    versionNumber: label.versionNumber,
    pageNumber: passage.pageStart,
    content: passage.content,
    spans: passage.spans,
  };
}

function toPreview(passage: CitablePassage): PassagePreview {
  return {
    chunkId: passage.chunkId,
    documentId: passage.documentId,
    documentTitle: passage.documentTitle,
    versionNumber: passage.versionNumber,
    pageNumber: passage.pageNumber,
    excerpt: passage.content.slice(0, PASSAGE_EXCERPT_LENGTH),
  };
}

function offTopicAnswer(evidence: EvidenceResult): AnswerResult {
  return assemble({
    state: "not_found",
    summary: OFF_TOPIC_SUMMARY,
    claims: [],
    trace: buildTrace(evidence, 0, 0),
    closestPassages: [],
  });
}

function withheldAnswer(evidence: EvidenceResult): AnswerResult {
  return assemble({
    state: "not_found",
    summary: WITHHELD_SUMMARY,
    claims: [],
    trace: buildTrace(evidence, 0, 0),
    closestPassages: [],
  });
}

function verifiedAnswer(
  answer: ModelAnswer,
  citable: CitablePassage[],
  evidence: EvidenceResult,
): AnswerResult {
  const { verified, rejectedCount } = verifyModelClaims(answer.claims, citable);
  const state = resolveAnswerState({
    claims: verified,
    modelSaysConflicting: answer.conflicting,
    missingAspects: answer.missingAspects,
  });
  const trace = buildTrace(evidence, verified.length, rejectedCount);
  if (state === "not_found") {
    return assemble({
      state,
      summary: NOT_FOUND_SUMMARY,
      claims: [],
      trace,
      closestPassages: citable.map(toPreview),
    });
  }
  return assemble({
    state,
    summary: summaryOf(verified),
    claims: verified,
    trace,
    missingAspects: answer.missingAspects ?? undefined,
  });
}

/** Each sentence comes from a claim whose quote was verified, so the headline cannot say more than the sources. */
function summaryOf(claims: VerifiedClaim[]): string {
  return claims.map((claim) => claim.text).join(" ");
}

function buildTrace(
  evidence: EvidenceResult,
  quotesVerified: number,
  quotesRejected: number,
): RetrievalTrace {
  return {
    documentsSearched: new Set(evidence.passages.map((passage) => passage.documentId)).size,
    passagesFound: evidence.candidateCount,
    passagesReranked: Math.min(evidence.candidateCount, RERANK_POOL_SIZE),
    passagesKept: evidence.passages.length,
    quotesVerified,
    quotesRejected,
  };
}

interface AnswerParts {
  state: AnswerResult["state"];
  summary: string;
  claims: VerifiedClaim[];
  trace: RetrievalTrace;
  missingAspects?: string;
  closestPassages?: PassagePreview[];
}

/** Builds the exact shape the state requires, and parses it so a shape mistake fails here, not in the client. */
function assemble(parts: AnswerParts): AnswerResult {
  const base = { summary: parts.summary, trace: parts.trace };
  if (parts.state === "not_found") {
    return answerResultSchema.parse({
      ...base,
      state: "not_found",
      claims: [],
      closestPassages: parts.closestPassages ?? [],
    });
  }
  if (parts.state === "partial") {
    return answerResultSchema.parse({
      ...base,
      state: "partial",
      claims: parts.claims,
      missingAspects: parts.missingAspects ?? "",
    });
  }
  return answerResultSchema.parse({ ...base, state: parts.state, claims: parts.claims });
}
