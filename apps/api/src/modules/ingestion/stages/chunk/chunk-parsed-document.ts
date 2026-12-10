import type { ParsedBlock, ParsedDocument } from "../../parsed-document.js";
import type { ChunkKind, DocumentChunk } from "./document-chunk.js";
import { tokensToCharacters } from "./estimate-token-count.js";
import { joinLocatedTexts, sliceLocatedText, type LocatedText } from "./located-text.js";
import { splitIntoPieces } from "./split-into-pieces.js";
import { splitTableBlock } from "./split-table-block.js";

const TARGET_CHUNK_CHARACTERS = tokensToCharacters(500);
const OVERLAP_CHARACTERS = Math.round(TARGET_CHUNK_CHARACTERS * 0.15);
const PARAGRAPH_SEPARATOR = "\n\n";

interface BufferedText extends LocatedText {
  pageStart: number;
  pageEnd: number;
  /** Text repeated from the previous chunk; a buffer holding only this is never emitted. */
  isOverlap?: boolean;
}

interface HeadingEntry {
  level: number;
  text: string;
}

/** The trailing ~15% of a chunk, starting at a sentence (or word) boundary, to repeat next. */
function takeOverlap(chunk: BufferedText): BufferedText | null {
  const earliestStart = Math.max(0, chunk.text.length - OVERLAP_CHARACTERS);
  const tail = chunk.text.slice(earliestStart);
  const sentenceStart = tail.search(/(?<=[.!?]\s)\S/);
  const wordStart = tail.indexOf(" ") + 1;
  const offset = sentenceStart > 0 ? sentenceStart : wordStart;
  if (offset <= 0) return null;
  const overlap = sliceLocatedText(chunk, earliestStart + offset, chunk.text.length);
  if (overlap.text.trim().length === 0) return null;
  const pages = overlap.spans.map((span) => span.pageNumber);
  return {
    ...overlap,
    pageStart: pages.length > 0 ? Math.min(...pages) : chunk.pageEnd,
    pageEnd: pages.length > 0 ? Math.max(...pages) : chunk.pageEnd,
    isOverlap: true,
  };
}

/**
 * Turns parsed blocks into retrieval chunks of about 500 tokens with 15% overlap. Headings start
 * new sections (no overlap across them), tables are never split mid-row, and every table row
 * also becomes its own small unit pointing back to its table.
 */
export function chunkParsedDocument(document: ParsedDocument): DocumentChunk[] {
  const chunks: DocumentChunk[] = [];
  const headingStack: HeadingEntry[] = [];
  let buffer: BufferedText[] = [];

  const currentHeadingPath = () => headingStack.map((heading) => heading.text).join(" > ");

  const emitChunk = (
    kind: ChunkKind,
    located: LocatedText,
    pages: { pageStart: number; pageEnd: number },
    parentChunkIndex: number | null,
  ): number => {
    const chunkIndex = chunks.length;
    chunks.push({
      chunkIndex,
      kind,
      content: located.text,
      headingPath: currentHeadingPath(),
      pageStart: pages.pageStart,
      pageEnd: pages.pageEnd,
      spans: located.spans,
      parentChunkIndex,
    });
    return chunkIndex;
  };

  const flushBuffer = (keepOverlap: boolean) => {
    if (buffer.every((part) => part.isOverlap)) {
      buffer = [];
      return;
    }
    const joined: BufferedText = {
      ...joinLocatedTexts(buffer, PARAGRAPH_SEPARATOR),
      pageStart: Math.min(...buffer.map((part) => part.pageStart)),
      pageEnd: Math.max(...buffer.map((part) => part.pageEnd)),
    };
    emitChunk("text", joined, joined, null);
    const overlap = keepOverlap ? takeOverlap(joined) : null;
    buffer = overlap ? [overlap] : [];
  };

  const bufferedLength = () =>
    buffer.reduce((total, part) => total + part.text.length + PARAGRAPH_SEPARATOR.length, 0);

  const addHeading = (block: ParsedBlock) => {
    flushBuffer(false);
    const level = block.headingLevel ?? 1;
    while ((headingStack.at(-1)?.level ?? 0) >= level) headingStack.pop();
    headingStack.push({ level, text: block.text });
  };

  const addTable = (block: ParsedBlock) => {
    flushBuffer(false);
    const pages = { pageStart: block.pageStart, pageEnd: block.pageEnd };
    for (const part of splitTableBlock(block, TARGET_CHUNK_CHARACTERS)) {
      const tableChunkIndex = emitChunk("table", part.table, pages, null);
      for (const row of part.rows) emitChunk("table_row", row, pages, tableChunkIndex);
    }
  };

  const addParagraph = (block: ParsedBlock) => {
    const located = { text: block.text, spans: block.spans };
    const pieces =
      block.text.length > TARGET_CHUNK_CHARACTERS
        ? splitIntoPieces(located, TARGET_CHUNK_CHARACTERS)
        : [located];
    for (const piece of pieces) {
      if (buffer.length > 0 && bufferedLength() + piece.text.length > TARGET_CHUNK_CHARACTERS) {
        flushBuffer(true);
      }
      buffer.push({ ...piece, pageStart: block.pageStart, pageEnd: block.pageEnd });
    }
  };

  for (const block of document.blocks) {
    if (block.text.trim().length === 0) continue;
    if (block.kind === "heading") addHeading(block);
    else if (block.kind === "table") addTable(block);
    else addParagraph(block);
  }
  flushBuffer(false);
  return chunks;
}
