import { verifyQuoteInChunk } from "../modules/chat/verify-quote-in-chunk.js";

export interface QuoteCheckTotals {
  tested: number;
  exactAccepted: number;
  alteredRejected: number;
}

const SENTENCE_BREAK = /(?<=[.!?])\s+/;
const FIRST_NUMBER = /\d+/;

/** One exact sentence from the passage, and the same sentence with its first figure changed. */
export function buildQuoteCase(passage: string): { exact: string; altered: string } | null {
  const sentence = passage.split(SENTENCE_BREAK).find((candidate) => FIRST_NUMBER.test(candidate));
  if (!sentence) return null;
  const altered = sentence.replace(FIRST_NUMBER, (figure) => String(Number(figure) + 1));
  return { exact: sentence, altered };
}

/** An exact quote must pass the verifier, and a quote with a changed figure must not. */
export function scoreQuoteChecks(passages: string[]): QuoteCheckTotals {
  return passages.reduce<QuoteCheckTotals>(
    (totals, passage) => {
      const quoteCase = buildQuoteCase(passage);
      if (!quoteCase) return totals;
      return {
        tested: totals.tested + 1,
        exactAccepted:
          totals.exactAccepted + (verifyQuoteInChunk(quoteCase.exact, passage) ? 1 : 0),
        alteredRejected:
          totals.alteredRejected + (verifyQuoteInChunk(quoteCase.altered, passage) ? 0 : 1),
      };
    },
    { tested: 0, exactAccepted: 0, alteredRejected: 0 },
  );
}
