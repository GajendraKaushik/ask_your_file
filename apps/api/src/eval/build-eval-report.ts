import type { QuoteCheckTotals } from "./score-quote-check.js";
import type { RetrievalSummary, ThresholdPoint } from "./score-retrieval.js";

export interface ReportRow {
  id: string;
  type: string;
  strength: string;
  topScore: number | null;
  topDocument: string | null;
  correct: boolean | null;
}

interface EvalReportInput {
  corpus: string;
  generatedAt: string;
  summary: RetrievalSummary;
  quote: QuoteCheckTotals;
  sweep: ThresholdPoint[];
  configuredThreshold: number;
  chosenThreshold: number | null;
  abstentionFloor: number;
  rows: ReportRow[];
}

function percent(value: number | null): string {
  return value === null ? "n/a" : `${Math.round(value * 100)}%`;
}

function score(value: number | null): string {
  return value === null ? "–" : value.toFixed(2);
}

function summaryTable(summary: RetrievalSummary, quote: QuoteCheckTotals): string {
  return [
    "| Measure | Result |",
    "| --- | --- |",
    `| Abstention accuracy (unanswerable questions refused) | ${percent(summary.abstentionAccuracy)} |`,
    `| Answerable recall (right file and page at the top) | ${percent(summary.answerableRecall)} |`,
    `| Citation precision (answers given that cite the right file and page) | ${percent(summary.citationPrecision)} |`,
    `| Exact quotes accepted by the verifier | ${quote.exactAccepted} of ${quote.tested} |`,
    `| Quotes with a changed figure rejected | ${quote.alteredRejected} of ${quote.tested} |`,
    `| Injected post retrieved for its own question | ${summary.injectionRetrieved} of ${summary.injectionQuestions} |`,
  ].join("\n");
}

function sweepTable(points: ThresholdPoint[]): string {
  const header = "| Threshold | Abstention | Answerable recall |\n| --- | --- | --- |";
  const body = points.map(
    (p) =>
      `| ${p.threshold.toFixed(1)} | ${percent(p.abstentionAccuracy)} | ${percent(p.answerableRecall)} |`,
  );
  return [header, ...body].join("\n");
}

function rowTable(rows: ReportRow[]): string {
  const header =
    "| Question | Type | Evidence | Top score | Top file | Correct |\n| --- | --- | --- | --- | --- | --- |";
  const body = rows.map(
    (r) =>
      `| ${r.id} | ${r.type} | ${r.strength} | ${score(r.topScore)} | ${r.topDocument ?? "–"} | ${r.correct === null ? "–" : r.correct ? "yes" : "no"} |`,
  );
  return [header, ...body].join("\n");
}

/** The report states the threshold in force next to the sweep, so the two can be checked against each other. */
export function buildEvalReport(input: EvalReportInput): string {
  const verdict =
    input.chosenThreshold === null
      ? `No threshold reaches the ${percent(input.abstentionFloor)} abstention floor; the configured threshold is kept.`
      : `Chosen threshold: ${input.chosenThreshold.toFixed(1)} (the strictest that keeps abstention at or above ${percent(input.abstentionFloor)}, at the best recall). Configured: ${input.configuredThreshold.toFixed(1)}.`;
  return [
    "# Retrieval evaluation",
    "",
    `Corpus: ${input.corpus}. Generated ${input.generatedAt}.`,
    "",
    "Scope: retrieval and the evidence gate only. Answer text is not scored, because no language model key was set when this ran, so answer-level abstention, quote rejection from model output and injection resistance in generated answers are not measured here.",
    "",
    "## Results",
    "",
    summaryTable(input.summary, input.quote),
    "",
    "## Evidence threshold sweep",
    "",
    verdict,
    "",
    sweepTable(input.sweep),
    "",
    "## Questions",
    "",
    rowTable(input.rows),
    "",
  ].join("\n");
}
