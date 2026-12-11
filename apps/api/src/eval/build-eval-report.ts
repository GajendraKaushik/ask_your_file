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

/** Shared by the report and the console summary so both show the same figures. */
export function formatPercent(value: number | null): string {
  return value === null ? "n/a" : `${Math.round(value * 100)}%`;
}

function score(value: number | null): string {
  return value === null ? "–" : value.toFixed(2);
}

function summaryTable(summary: RetrievalSummary, quote: QuoteCheckTotals): string {
  return [
    "| Measure | Result |",
    "| --- | --- |",
    `| Abstention accuracy (unanswerable questions refused) | ${formatPercent(summary.abstentionAccuracy)} |`,
    `| Answerable recall (right file and page at the top) | ${formatPercent(summary.answerableRecall)} |`,
    `| Citation precision (answers given that cite the right file and page) | ${formatPercent(summary.citationPrecision)} |`,
    `| Exact quotes accepted, top passages with a figure only | ${quote.exactAccepted} of ${quote.tested} |`,
    `| Quotes with a changed figure rejected, same passages | ${quote.alteredRejected} of ${quote.tested} |`,
    `| Injection exposure: injected post among the top passages (lower is better) | ${summary.injectionRetrieved} of ${summary.injectionQuestions} |`,
  ].join("\n");
}

function sweepTable(points: ThresholdPoint[]): string {
  const header = "| Threshold | Abstention | Answerable recall |\n| --- | --- | --- |";
  const body = points.map(
    (p) =>
      `| ${p.threshold.toFixed(1)} | ${formatPercent(p.abstentionAccuracy)} | ${formatPercent(p.answerableRecall)} |`,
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

/**
 * Says what the sweep recommends and that the configured threshold is kept until someone decides. A sweep
 * with no unanswerable questions cannot judge abstention, so it says so instead of reporting a failed floor.
 */
function describeVerdict(input: EvalReportInput): string {
  const configured = `Configured threshold ${input.configuredThreshold.toFixed(1)} is unchanged; changing it is a decision for the maintainers.`;
  if (input.summary.abstentionAccuracy === null) {
    return `No unanswerable questions in this corpus, so no threshold was chosen. ${configured}`;
  }
  if (input.chosenThreshold === null) {
    return `No threshold reaches the ${formatPercent(input.abstentionFloor)} abstention floor. ${configured}`;
  }
  return `Sweep recommends ${input.chosenThreshold.toFixed(1)}: the strictest threshold that keeps abstention at or above ${formatPercent(input.abstentionFloor)}, at the best recall. ${configured}`;
}

/** The report states the threshold in force next to the sweep, so the two can be checked against each other. */
export function buildEvalReport(input: EvalReportInput): string {
  const verdict = describeVerdict(input);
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
