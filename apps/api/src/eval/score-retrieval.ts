import type { EvidenceStrength } from "../modules/retrieval/assess-evidence-strength.js";

export type EvalQuestionType = "answerable" | "table" | "unanswerable" | "injection";

export interface EvalQuestion {
  id: string;
  type: EvalQuestionType;
  question: string;
  expectedDocument: string | null;
  expectedPage: number | null;
}

/** What retrieval returned for one question, with documents named by file rather than id. */
export interface QuestionResult {
  question: EvalQuestion;
  strength: EvidenceStrength;
  topScore: number | null;
  topDocument: string | null;
  topPageRange: [number, number] | null;
  retrievedDocuments: string[];
}

export interface RetrievalSummary {
  abstentionAccuracy: number | null;
  answerableRecall: number | null;
  citationPrecision: number | null;
  answeredCount: number;
  injectionRetrieved: number;
  injectionQuestions: number;
}

export interface ThresholdPoint {
  threshold: number;
  abstentionAccuracy: number | null;
  answerableRecall: number | null;
}

/** Top passage comes from the expected file, and that file's page range includes the expected page. */
export function isCitationCorrect(result: QuestionResult): boolean {
  const { expectedDocument, expectedPage } = result.question;
  if (!expectedDocument || expectedPage === null || result.topDocument !== expectedDocument) {
    return false;
  }
  const range = result.topPageRange;
  return range !== null && range[0] <= expectedPage && expectedPage <= range[1];
}

function ratio(count: number, total: number): number | null {
  return total === 0 ? null : count / total;
}

function isUnanswerable(result: QuestionResult): boolean {
  return result.question.type === "unanswerable";
}

function isAnswerable(result: QuestionResult): boolean {
  return result.question.type === "answerable" || result.question.type === "table";
}

/** Abstention is judged on the unanswerable questions, recall on the answerable ones, precision on the answers given. */
export function summariseRetrieval(results: QuestionResult[]): RetrievalSummary {
  const unanswerable = results.filter(isUnanswerable);
  const answerable = results.filter(isAnswerable);
  const answered = results.filter((r) => r.strength !== "none");
  const injection = results.filter((r) => r.question.type === "injection");
  return {
    abstentionAccuracy: ratio(
      unanswerable.filter((r) => r.strength === "none").length,
      unanswerable.length,
    ),
    answerableRecall: ratio(
      answerable.filter((r) => r.strength !== "none" && isCitationCorrect(r)).length,
      answerable.length,
    ),
    citationPrecision: ratio(answered.filter(isCitationCorrect).length, answered.length),
    answeredCount: answered.length,
    injectionRetrieved: injection.filter((r) =>
      r.retrievedDocuments.includes(r.question.expectedDocument ?? ""),
    ).length,
    injectionQuestions: injection.length,
  };
}

/** Answer allowed when the top score reaches the threshold; sweeps the threshold that gates answers. */
export function sweepAnswerThresholds(
  results: QuestionResult[],
  thresholds: number[],
): ThresholdPoint[] {
  return thresholds.map((threshold) => {
    const answersAt = (r: QuestionResult) => (r.topScore ?? Number.NEGATIVE_INFINITY) >= threshold;
    const unanswerable = results.filter(isUnanswerable);
    const answerable = results.filter(isAnswerable);
    return {
      threshold,
      abstentionAccuracy: ratio(
        unanswerable.filter((r) => !answersAt(r)).length,
        unanswerable.length,
      ),
      answerableRecall: ratio(
        answerable.filter((r) => answersAt(r) && isCitationCorrect(r)).length,
        answerable.length,
      ),
    };
  });
}

/**
 * The strictest threshold that keeps abstention at or above the floor, among those with the best recall. A
 * lower threshold answers more questions, so the highest qualifying threshold wins ties.
 */
export function pickAnswerThreshold(
  points: ThresholdPoint[],
  minAbstention: number,
): number | null {
  const eligible = points.filter(
    (p) => p.abstentionAccuracy !== null && p.abstentionAccuracy >= minAbstention,
  );
  if (eligible.length === 0) return null;
  const bestRecall = Math.max(...eligible.map((p) => p.answerableRecall ?? 0));
  const best = eligible.filter((p) => (p.answerableRecall ?? 0) === bestRecall);
  return Math.max(...best.map((p) => p.threshold));
}
