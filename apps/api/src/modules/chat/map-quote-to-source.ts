import type { HighlightBox } from "@cwyd/shared";
import type { SourceSpan } from "../ingestion/parsed-document.js";
import {
  locateQuoteRanges,
  normaliseForComparison,
  type QuoteRange,
} from "./verify-quote-in-chunk.js";

interface QuoteSource {
  /** The page the quote is on, or null when no line of the chunk can be named. */
  pageNumber: number | null;
  /** Exact occurrences only; a fuzzy match is named by page but not drawn. */
  highlightBoxes: HighlightBox[];
}

/**
 * Where a verified quote sits on the page. Each source span is a line with a character range; an exact
 * occurrence covers the part of the line its characters take up, estimated by character share. Quotes
 * that cross a page break produce boxes on each page.
 */
export function mapQuoteToSource(
  quote: string,
  chunkContent: string,
  spans: SourceSpan[],
): QuoteSource {
  const ranges = locateQuoteRanges(quote, chunkContent);
  if (ranges.length === 0) {
    return { pageNumber: pageOfBestLine(quote, chunkContent, spans), highlightBoxes: [] };
  }
  const highlightBoxes = ranges.flatMap((range) =>
    spans.flatMap((span) => boxForSpan(span, range)),
  );
  return { pageNumber: highlightBoxes[0]?.pageNumber ?? null, highlightBoxes };
}

/** The page of the line that shares the most words with the quote. */
function pageOfBestLine(quote: string, chunkContent: string, spans: SourceSpan[]): number | null {
  const quoteWords = new Set(normaliseForComparison(quote).split(" "));
  let best: { pageNumber: number; shared: number } | null = null;
  for (const span of spans) {
    const lineWords = normaliseForComparison(
      chunkContent.slice(span.charStart, span.charEnd),
    ).split(" ");
    const shared = lineWords.filter((word) => quoteWords.has(word)).length;
    if (shared > (best?.shared ?? 0)) best = { pageNumber: span.pageNumber, shared };
  }
  return best?.pageNumber ?? null;
}

function boxForSpan(span: SourceSpan, range: QuoteRange): HighlightBox[] {
  const spanLength = span.charEnd - span.charStart;
  const overlapStart = Math.max(span.charStart, range.charStart);
  const overlapEnd = Math.min(span.charEnd, range.charEnd);
  if (spanLength <= 0 || overlapEnd <= overlapStart) return [];
  const fromShare = (overlapStart - span.charStart) / spanLength;
  const toShare = (overlapEnd - span.charStart) / spanLength;
  return [
    {
      pageNumber: span.pageNumber,
      x: span.x + fromShare * span.width,
      y: span.y,
      width: (toShare - fromShare) * span.width,
      height: span.height,
    },
  ];
}
