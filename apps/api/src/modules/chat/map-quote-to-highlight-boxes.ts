import type { HighlightBox } from "@cwyd/shared";
import type { SourceSpan } from "../ingestion/parsed-document.js";
import { locateQuoteInChunk, type QuoteRange } from "./verify-quote-in-chunk.js";

/**
 * Page boxes that cover a quote. Each source span is a line of the page with a character range; the
 * part of the line the quote covers is estimated by its share of the line's characters. Quotes that
 * span pages produce boxes on each page.
 */
export function mapQuoteToHighlightBoxes(
  quote: string,
  chunkContent: string,
  spans: SourceSpan[],
): HighlightBox[] {
  const range = locateQuoteInChunk(quote, chunkContent);
  if (!range) return [];
  return spans.flatMap((span) => boxForSpan(span, range));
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
