import type { ParsedBlock, SourceSpan } from "../../parsed-document.js";
import { detectTableRegions, type TableRegion } from "./detect-table-regions.js";
import type { PdfPageLines, TextLine } from "./pdf-text-types.js";
import { renderTableAsMarkdown } from "./render-table-as-markdown.js";

/** A vertical gap larger than this many font sizes starts a new paragraph. */
const PARAGRAPH_BREAK_GAP = 0.8;
/** Lines whose font sizes differ by more than this many points belong to different blocks. */
const MIN_FONT_SIZE_CHANGE_POINTS = 1;
const MARKDOWN_SEPARATOR_LINES = 1;

type HeadingLevelLookup = (line: TextLine) => number | null;

function toSourceSpan(line: TextLine, page: PdfPageLines, charStart: number, charEnd: number): SourceSpan {
  const clamp = (value: number) => Math.min(1, Math.max(0, value));
  return {
    pageNumber: page.pageNumber,
    x: clamp(line.x / page.width),
    y: clamp(line.top / page.height),
    width: clamp((line.right - line.x) / page.width),
    height: clamp((line.bottom - line.top) / page.height),
    charStart,
    charEnd,
  };
}

function createSingleLineBlock(
  line: TextLine,
  page: PdfPageLines,
  headingLevel: number | null,
): ParsedBlock {
  return {
    kind: headingLevel === null ? "paragraph" : "heading",
    text: line.text,
    pageStart: page.pageNumber,
    pageEnd: page.pageNumber,
    headingLevel,
    tableRows: null,
    spans: [toSourceSpan(line, page, 0, line.text.length)],
  };
}

/** Joins a line onto a paragraph or heading, re-joining words hyphenated across the break. */
function appendLineToBlock(paragraph: ParsedBlock, line: TextLine, page: PdfPageLines): void {
  const isHyphenatedWord = /[a-z]-$/i.test(paragraph.text) && /^[a-z]/.test(line.text);
  if (isHyphenatedWord) {
    paragraph.text = paragraph.text.slice(0, -1);
    const previousSpan = paragraph.spans.at(-1);
    if (previousSpan) previousSpan.charEnd = paragraph.text.length;
  } else {
    paragraph.text = `${paragraph.text} `;
  }
  const charStart = paragraph.text.length;
  paragraph.text += line.text;
  paragraph.spans.push(toSourceSpan(line, page, charStart, paragraph.text.length));
  paragraph.pageEnd = page.pageNumber;
}

/** A sentence left open at the bottom of a page and picked up in lower case continues there. */
function continuesOnNextPage(paragraph: ParsedBlock, line: TextLine): boolean {
  return !/[.!?:]["')\]]?$/.test(paragraph.text) && /^[a-z]/.test(line.text);
}

function createTableBlock(region: TableRegion, page: PdfPageLines): ParsedBlock {
  const text = renderTableAsMarkdown(region.rows);
  const markdownLines = text.split("\n");
  const rowLines = page.lines.slice(region.firstLineIndex, region.firstLineIndex + region.lineCount);
  let offset = 0;
  const lineOffsets = markdownLines.map((markdownLine) => {
    const start = offset;
    offset += markdownLine.length + 1;
    return { start, end: start + markdownLine.length };
  });
  const spans = rowLines.map((line, rowIndex) => {
    const markdownLineIndex = rowIndex === 0 ? 0 : rowIndex + MARKDOWN_SEPARATOR_LINES;
    const range = lineOffsets[markdownLineIndex] ?? { start: 0, end: text.length };
    return toSourceSpan(line, page, range.start, range.end);
  });
  return {
    kind: "table",
    text,
    pageStart: page.pageNumber,
    pageEnd: page.pageNumber,
    headingLevel: null,
    tableRows: region.rows,
    spans,
  };
}

function startsNewParagraph(previous: TextLine, next: TextLine): boolean {
  const movedToNextColumn = next.top < previous.top;
  if (movedToNextColumn) return true;
  const gap = next.top - previous.bottom;
  const hasFontChange = Math.abs(next.fontSize - previous.fontSize) > MIN_FONT_SIZE_CHANGE_POINTS;
  return hasFontChange || gap > PARAGRAPH_BREAK_GAP * Math.max(previous.fontSize, next.fontSize);
}

interface PageBlocks {
  blocks: ParsedBlock[];
  /** The paragraph still open when the page ended, which the next page may continue. */
  openParagraph: ParsedBlock | null;
}

function buildPageBlocks(
  page: PdfPageLines,
  headingLevelOf: HeadingLevelLookup,
  paragraphFromPreviousPage: ParsedBlock | null,
): PageBlocks {
  const tableStartingAt = new Map(
    detectTableRegions(page.lines, page.width).map((region) => [region.firstLineIndex, region]),
  );
  const blocks: ParsedBlock[] = [];
  let paragraph: ParsedBlock | null = null;
  let heading: ParsedBlock | null = null;
  let previousLine: TextLine | null = null;
  let carriedParagraph = paragraphFromPreviousPage;

  for (let index = 0; index < page.lines.length; index += 1) {
    const line = page.lines[index];
    if (!line) continue;
    const table = tableStartingAt.get(index);
    if (table) {
      blocks.push(createTableBlock(table, page));
      paragraph = null;
      heading = null;
      previousLine = null;
      carriedParagraph = null;
      index += table.lineCount - 1;
      continue;
    }
    const headingLevel = headingLevelOf(line);
    const continuesCarried =
      carriedParagraph !== null &&
      headingLevel === null &&
      continuesOnNextPage(carriedParagraph, line);
    if (carriedParagraph && continuesCarried) {
      appendLineToBlock(carriedParagraph, line, page);
      paragraph = carriedParagraph;
    } else if (headingLevel !== null) {
      const wrapsPreviousHeading =
        heading?.headingLevel === headingLevel &&
        previousLine !== null &&
        !startsNewParagraph(previousLine, line);
      if (heading && wrapsPreviousHeading) {
        appendLineToBlock(heading, line, page);
      } else {
        heading = createSingleLineBlock(line, page, headingLevel);
        blocks.push(heading);
      }
      paragraph = null;
    } else if (paragraph && previousLine && !startsNewParagraph(previousLine, line)) {
      appendLineToBlock(paragraph, line, page);
    } else {
      paragraph = createSingleLineBlock(line, page, null);
      blocks.push(paragraph);
    }
    if (headingLevel === null) heading = null;
    carriedParagraph = null;
    previousLine = line;
  }
  return { blocks, openParagraph: paragraph };
}

/** Turns cleaned lines into headings, paragraphs and Markdown tables, with source positions. */
export function buildParsedBlocks(
  pages: PdfPageLines[],
  headingLevelOf: HeadingLevelLookup,
): ParsedBlock[] {
  const blocks: ParsedBlock[] = [];
  let openParagraph: ParsedBlock | null = null;
  for (const page of pages) {
    const pageBlocks = buildPageBlocks(page, headingLevelOf, openParagraph);
    blocks.push(...pageBlocks.blocks);
    openParagraph = pageBlocks.openParagraph;
  }
  return blocks;
}
