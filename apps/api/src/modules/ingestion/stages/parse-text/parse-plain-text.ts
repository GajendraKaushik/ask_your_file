import type { ParsedBlock, ParsedDocument } from "../../parsed-document.js";
import { decodeTextBytes } from "./decode-text-bytes.js";

/** Plain text and Markdown have no pages; all of their text sits on page 1. */
const SINGLE_PAGE = 1;
const ATX_HEADING_LINE_PATTERN = /^(#{1,6})\s+(.*\S)\s*$/;

type PlainTextFormat = "text" | "markdown";

function block(text: string, headingLevel: number | null): ParsedBlock {
  return {
    kind: headingLevel === null ? "paragraph" : "heading",
    text,
    pageStart: SINGLE_PAGE,
    pageEnd: SINGLE_PAGE,
    headingLevel,
    tableRows: null,
    spans: [],
  };
}

/**
 * Reads text into paragraphs split at blank lines. In Markdown, an ATX heading on the first line
 * of a paragraph becomes a heading block and the rest of it stays text. Raw HTML is never
 * rendered; it is kept as text.
 */
export function parsePlainText(bytes: Buffer, format: PlainTextFormat): ParsedDocument {
  const blocks = splitIntoParagraphs(decodeTextBytes(bytes)).flatMap((paragraph) =>
    format === "markdown" ? blocksFromMarkdownParagraph(paragraph) : [block(paragraph, null)],
  );
  return {
    pageCount: SINGLE_PAGE,
    blocks,
    scannedPageNumbers: [],
    hiddenTextRuns: [],
  };
}

function splitIntoParagraphs(text: string): string[] {
  return text
    .replace(/\r\n?/g, "\n")
    .split(/\n\s*\n/)
    .map((paragraph) => paragraph.trim())
    .filter((paragraph) => paragraph.length > 0);
}

function blocksFromMarkdownParagraph(paragraph: string): ParsedBlock[] {
  const [firstLine = "", ...restLines] = paragraph.split("\n");
  const heading = ATX_HEADING_LINE_PATTERN.exec(firstLine);
  if (!heading) return [block(paragraph, null)];
  const headingBlock = block(heading[2] ?? "", heading[1]?.length ?? 1);
  const rest = restLines.join("\n").trim();
  return rest.length > 0 ? [headingBlock, block(rest, null)] : [headingBlock];
}
