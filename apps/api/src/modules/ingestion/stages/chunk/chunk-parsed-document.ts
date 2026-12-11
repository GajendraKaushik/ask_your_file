import type { ParsedBlock, ParsedDocument, SourceSpan } from "../../parsed-document.js";
import { MAX_CHUNK_CHARACTERS, OVERLAP_RATIO } from "./chunk-size.js";
import type { ChunkKind, DocumentChunk } from "./document-chunk.js";
import { joinLocatedTexts, sliceLocatedText, type LocatedText } from "./located-text.js";
import { splitIntoPieces } from "./split-into-pieces.js";
import { splitTableBlock } from "./split-table-block.js";

const OVERLAP_CHARACTERS = Math.round(MAX_CHUNK_CHARACTERS * OVERLAP_RATIO);
/** Long paragraphs are cut this short, so the next piece always leaves room for an overlap. */
const PIECE_CHARACTERS = MAX_CHUNK_CHARACTERS - OVERLAP_CHARACTERS;
const PARAGRAPH_SEPARATOR = "\n\n";
const SENTENCE_SEPARATOR = " ";

interface PageRange {
  pageStart: number;
  pageEnd: number;
}

/** Text waiting to become a chunk. `startsBlock` marks where a new paragraph begins. */
interface BufferedPart extends LocatedText, PageRange {
  startsBlock: boolean;
  isOverlap: boolean;
}

interface HeadingEntry {
  level: number;
  text: string;
}

/** The pages a text's own source boxes cover, or the fallback when it has none. */
function pageRangeOf(located: LocatedText, fallback: PageRange): PageRange {
  const pages = located.spans.map((span: SourceSpan) => span.pageNumber);
  if (pages.length === 0) return fallback;
  return { pageStart: Math.min(...pages), pageEnd: Math.max(...pages) };
}

function rangeOfParts(parts: PageRange[]): PageRange {
  return {
    pageStart: Math.min(...parts.map((part) => part.pageStart)),
    pageEnd: Math.max(...parts.map((part) => part.pageEnd)),
  };
}

/** Joins buffered parts: a new block starts a paragraph, a split inside one continues it. */
function joinParts(parts: BufferedPart[]): LocatedText {
  return parts.reduce<LocatedText>(
    (joined, part) =>
      joinLocatedTexts(
        [joined, part],
        joined.text.length === 0 ? "" : part.startsBlock ? PARAGRAPH_SEPARATOR : SENTENCE_SEPARATOR,
      ),
    { text: "", spans: [] },
  );
}

/**
 * The tail of a chunk, starting at a sentence (or word) boundary, to repeat in the next chunk.
 * It is at most `limit` characters, so the next chunk still fits the cap.
 */
function takeOverlap(chunk: LocatedText, fallback: PageRange, limit: number): BufferedPart | null {
  const earliestStart = Math.max(0, chunk.text.length - limit);
  const tail = chunk.text.slice(earliestStart);
  const sentenceStart = tail.search(/(?<=[.!?]\s)\S/);
  const wordStart = tail.indexOf(" ") + 1;
  const offset = sentenceStart > 0 ? sentenceStart : wordStart;
  if (offset <= 0) return null;
  const overlap = sliceLocatedText(chunk, earliestStart + offset, chunk.text.length);
  if (overlap.text.trim().length === 0) return null;
  return {
    ...overlap,
    ...pageRangeOf(overlap, fallback),
    startsBlock: false,
    isOverlap: true,
  };
}

/**
 * Turns parsed blocks into retrieval chunks of at most MAX_CHUNK_CHARACTERS, with an overlap
 * between consecutive text chunks. Headings start new sections (no overlap across them), a heading with
 * no body of its own becomes a chunk of its own, tables are never split mid-row, and every table
 * row also becomes its own unit pointing back to its table.
 */
export function chunkParsedDocument(document: ParsedDocument): DocumentChunk[] {
  const chunks: DocumentChunk[] = [];
  const headingStack: HeadingEntry[] = [];
  let buffer: BufferedPart[] = [];
  let headingWithoutBody: ParsedBlock | null = null;

  const currentHeadingPath = () => headingStack.map((heading) => heading.text).join(" > ");

  const emitChunk = (
    kind: ChunkKind,
    located: LocatedText,
    pages: PageRange,
    parentChunkIndex: number | null,
  ): number => {
    const chunkIndex = chunks.length;
    chunks.push({
      chunkIndex,
      kind,
      content: located.text,
      headingPath: currentHeadingPath(),
      ...pageRangeOf(located, pages),
      spans: located.spans,
      parentChunkIndex,
    });
    return chunkIndex;
  };

  const bufferedLength = () =>
    buffer.reduce((total, part) => total + part.text.length + PARAGRAPH_SEPARATOR.length, 0);

  /** Emits the buffered text as a chunk, keeping at most `overlapLimit` characters for the next. */
  const flushBuffer = (overlapLimit: number) => {
    if (buffer.every((part) => part.isOverlap)) {
      buffer = [];
      return;
    }
    const joined = joinParts(buffer);
    const pages = rangeOfParts(buffer);
    emitChunk("text", joined, pages, null);
    const overlap = overlapLimit > 0 ? takeOverlap(joined, pages, overlapLimit) : null;
    buffer = overlap ? [overlap] : [];
  };

  const emitHeadingWithoutBody = () => {
    if (!headingWithoutBody) return;
    const pages = { pageStart: headingWithoutBody.pageStart, pageEnd: headingWithoutBody.pageEnd };
    const heading = { text: headingWithoutBody.text, spans: headingWithoutBody.spans };
    const pieces =
      heading.text.length > MAX_CHUNK_CHARACTERS
        ? splitIntoPieces(heading, MAX_CHUNK_CHARACTERS)
        : [heading];
    for (const piece of pieces) emitChunk("text", piece, pages, null);
    headingWithoutBody = null;
  };

  const addHeading = (block: ParsedBlock) => {
    flushBuffer(0);
    emitHeadingWithoutBody();
    const level = block.headingLevel ?? 1;
    while ((headingStack.at(-1)?.level ?? 0) >= level) headingStack.pop();
    headingStack.push({ level, text: block.text });
    headingWithoutBody = block;
  };

  const addTable = (block: ParsedBlock) => {
    flushBuffer(0);
    const parts = splitTableBlock(block, MAX_CHUNK_CHARACTERS);
    if (parts.length > 0) headingWithoutBody = null;
    const pages = { pageStart: block.pageStart, pageEnd: block.pageEnd };
    for (const part of parts) {
      const tableIndex = part.table ? emitChunk("table", part.table, pages, null) : null;
      for (const row of part.rows) {
        const pieces =
          row.text.length > MAX_CHUNK_CHARACTERS
            ? splitIntoPieces(row, MAX_CHUNK_CHARACTERS)
            : [row];
        for (const piece of pieces) emitChunk("table_row", piece, pages, tableIndex);
      }
    }
  };

  const addParagraph = (block: ParsedBlock) => {
    headingWithoutBody = null;
    const located = { text: block.text, spans: block.spans };
    const pieces =
      block.text.length > MAX_CHUNK_CHARACTERS
        ? splitIntoPieces(located, PIECE_CHARACTERS)
        : [located];
    const pages = { pageStart: block.pageStart, pageEnd: block.pageEnd };
    pieces.forEach((piece, index) => {
      const roomForOverlap = MAX_CHUNK_CHARACTERS - piece.text.length - PARAGRAPH_SEPARATOR.length;
      if (buffer.length > 0 && bufferedLength() + piece.text.length > MAX_CHUNK_CHARACTERS) {
        flushBuffer(Math.min(OVERLAP_CHARACTERS, roomForOverlap));
      }
      buffer.push({
        ...piece,
        ...pageRangeOf(piece, pages),
        startsBlock: index === 0,
        isOverlap: false,
      });
    });
  };

  for (const block of document.blocks) {
    if (block.text.trim().length === 0) continue;
    if (block.kind === "heading") addHeading(block);
    else if (block.kind === "table") addTable(block);
    else addParagraph(block);
  }
  flushBuffer(0);
  emitHeadingWithoutBody();
  return chunks;
}
