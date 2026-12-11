import type { SourceSpan } from "../../parsed-document.js";

/** Text plus the source boxes of its characters (span offsets relative to `text`). */
export interface LocatedText {
  text: string;
  spans: SourceSpan[];
}

/** The characters [start, end) of a located text, with the spans that cover them re-based. */
export function sliceLocatedText(source: LocatedText, start: number, end: number): LocatedText {
  const spans = source.spans
    .filter((span) => span.charEnd > start && span.charStart < end)
    .map((span) => ({
      ...span,
      charStart: Math.max(span.charStart, start) - start,
      charEnd: Math.min(span.charEnd, end) - start,
    }));
  return { text: source.text.slice(start, end), spans };
}

/** Joins located texts with a separator, shifting each part's spans to its new position. */
export function joinLocatedTexts(parts: LocatedText[], separator: string): LocatedText {
  let text = "";
  const spans: SourceSpan[] = [];
  for (const part of parts) {
    if (text.length > 0) text += separator;
    const offset = text.length;
    text += part.text;
    for (const span of part.spans) {
      spans.push({ ...span, charStart: span.charStart + offset, charEnd: span.charEnd + offset });
    }
  }
  return { text, spans };
}

/** Removes surrounding whitespace while keeping span offsets aligned with the text. */
export function trimLocatedText(source: LocatedText): LocatedText {
  const leading = source.text.length - source.text.trimStart().length;
  const trimmedLength = source.text.trim().length;
  return sliceLocatedText(source, leading, leading + trimmedLength);
}
