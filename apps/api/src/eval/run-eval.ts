import { readFile, readdir, writeFile } from "node:fs/promises";
import { extname } from "node:path";
import { createCrossEncoderReranker } from "../core/models/reranking-model.js";
import { createEmbeddingModel } from "../core/models/embedding-model.js";
import { createUserScopedDbClientFactory } from "../core/supabase/create-user-scoped-db-client-factory.js";
import { createEvidenceRetriever } from "../modules/retrieval/create-evidence-retriever.js";
import { WEAK_EVIDENCE_SCORE } from "../modules/retrieval/retrieval-settings.js";
import { buildEvalReport, formatPercent, type ReportRow } from "./build-eval-report.js";
import { createEvalAccount, deleteEvalAccount, type EvalAccount } from "./eval-account.js";
import { readEvalEnvironment, type EvalEnvironment } from "./eval-environment.js";
import { scoreQuoteChecks, type QuoteCheckTotals } from "./score-quote-check.js";
import {
  isCitationCorrect,
  pickAnswerThreshold,
  summariseRetrieval,
  sweepAnswerThresholds,
  type EvalQuestion,
  type QuestionResult,
  type RetrievalSummary,
  type ThresholdPoint,
} from "./score-retrieval.js";
import { uploadEvalDocuments } from "./upload-eval-documents.js";

/** An answer is allowed only when abstention on unanswerable questions is at least this high. */
const ABSTENTION_FLOOR = 0.9;
const SWEEP_START = -8;
const SWEEP_END = 4;
const SWEEP_STEP = 0.5;
const SUPPORTED_EXTENSIONS = new Set([".pdf", ".docx", ".txt", ".md", ".markdown"]);

interface RunOutput {
  results: QuestionResult[];
  topPassages: string[];
}

const retrieve = createEvidenceRetriever({
  embedder: createEmbeddingModel(),
  reranker: createCrossEncoderReranker(),
});

async function askQuestions(
  config: EvalEnvironment,
  account: EvalAccount,
  questions: EvalQuestion[],
  documentIds: Map<string, string>,
): Promise<RunOutput> {
  const db = createUserScopedDbClientFactory({
    supabaseUrl: config.supabaseUrl,
    supabasePublishableKey: config.supabasePublishableKey,
  })(account.accessToken);
  const output: RunOutput = { results: [], topPassages: [] };
  for (const question of questions) {
    const evidence = await retrieve(db, question.question);
    const top = evidence.passages[0];
    output.results.push({
      question,
      strength: evidence.strength,
      topScore: top?.score ?? null,
      topDocument: top ? (documentIds.get(top.documentId) ?? null) : null,
      topPageRange: top ? [top.pageStart, top.pageEnd] : null,
      retrievedDocuments: evidence.passages
        .map((passage) => documentIds.get(passage.documentId))
        .filter((name): name is string => name !== undefined),
    });
    if (top && question.type !== "unanswerable") output.topPassages.push(top.content);
  }
  return output;
}

function sweepGrid(): number[] {
  const steps = Math.round((SWEEP_END - SWEEP_START) / SWEEP_STEP);
  return Array.from({ length: steps + 1 }, (_, index) => SWEEP_START + index * SWEEP_STEP);
}

function toReportRows(results: QuestionResult[]): ReportRow[] {
  return results.map((result) => ({
    id: result.question.id,
    type: result.question.type,
    strength: result.strength,
    topScore: result.topScore,
    topDocument: result.topDocument,
    correct: result.question.type === "unanswerable" ? null : isCitationCorrect(result),
  }));
}

async function listDocumentFiles(directory: string): Promise<string[]> {
  const names = await readdir(directory);
  return names.filter((name) => SUPPORTED_EXTENSIONS.has(extname(name).toLowerCase())).sort();
}

function describeSummary(summary: RetrievalSummary, quote: QuoteCheckTotals): string {
  return [
    `abstention ${formatPercent(summary.abstentionAccuracy)}`,
    `answerable recall ${formatPercent(summary.answerableRecall)}`,
    `citation precision ${formatPercent(summary.citationPrecision)}`,
    `quotes ${quote.exactAccepted}/${quote.tested} exact accepted, ${quote.alteredRejected}/${quote.tested} altered rejected`,
  ].join(", ");
}

async function main(): Promise<void> {
  const config = readEvalEnvironment();
  const { questions } = JSON.parse(await readFile(config.questionsPath, "utf8")) as {
    questions: EvalQuestion[];
  };
  const fileNames = await listDocumentFiles(config.documentsDir);
  const account = await createEvalAccount(config);
  let runError: unknown = null;
  try {
    const documentIds = await uploadEvalDocuments(config, account.accessToken, fileNames);
    const output = await askQuestions(config, account, questions, documentIds);
    const summary = summariseRetrieval(output.results);
    const quote = scoreQuoteChecks(output.topPassages);
    const sweep: ThresholdPoint[] = sweepAnswerThresholds(output.results, sweepGrid());
    const chosen = pickAnswerThreshold(sweep, ABSTENTION_FLOOR);
    const report = buildEvalReport({
      corpus: config.corpusName,
      generatedAt: new Date().toISOString(),
      summary,
      quote,
      sweep,
      configuredThreshold: WEAK_EVIDENCE_SCORE,
      chosenThreshold: chosen,
      abstentionFloor: ABSTENTION_FLOOR,
      rows: toReportRows(output.results),
    });
    await writeFile(config.reportPath, report);
    process.stdout.write(
      `${describeSummary(summary, quote)}\nreport written: ${config.reportPath}\n`,
    );
  } catch (error) {
    runError = error;
  }
  await removeEvalAccount(config, account, runError);
  if (runError) throw runError;
}

/** Cleanup runs on every path. If it also fails, the original error still wins, so the cause is not hidden. */
async function removeEvalAccount(
  config: EvalEnvironment,
  account: EvalAccount,
  runError: unknown,
): Promise<void> {
  try {
    await deleteEvalAccount(config, account);
  } catch (cleanupError) {
    if (!runError) throw cleanupError;
    process.stderr.write(
      `cleanup failed; evaluation user ${account.userId} may remain: ${String(cleanupError)}\n`,
    );
  }
}

main().catch((error: unknown) => {
  process.stderr.write(
    `evaluation failed: ${error instanceof Error ? error.message : String(error)}\n`,
  );
  process.exitCode = 1;
});
