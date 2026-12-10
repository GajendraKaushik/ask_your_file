import type { ParsedBlock, SourceSpan } from "../../parsed-document.js";
import { renderTableAsMarkdown } from "../parse-pdf/render-table-as-markdown.js";
import type { LocatedText } from "./located-text.js";

export interface TablePart {
  /** A Markdown table (header row repeated) small enough for one chunk. */
  table: LocatedText;
  /** One "Header: value | Header: value" sentence per data row, for row-level retrieval. */
  rows: LocatedText[];
}

const MARKDOWN_LINES_BEFORE_FIRST_DATA_ROW = 2;

function describeRow(header: string[], row: string[]): string {
  return header
    .map((heading, index) => `${heading || `Column ${index + 1}`}: ${row[index] ?? ""}`)
    .join(" | ");
}

/** Points a row's source box at the given characters of new text. */
function relocateSpan(span: SourceSpan | undefined, charStart: number, charEnd: number): SourceSpan[] {
  return span ? [{ ...span, charStart, charEnd }] : [];
}

function renderTablePart(
  header: string[],
  headerSpan: SourceSpan | undefined,
  dataRows: { cells: string[]; span: SourceSpan | undefined }[],
): TablePart {
  const text = renderTableAsMarkdown([header, ...dataRows.map((row) => row.cells)]);
  const lines = text.split("\n");
  const lineStarts = lines.map((_, index) =>
    lines.slice(0, index).reduce((offset, line) => offset + line.length + 1, 0),
  );
  const lineRange = (lineIndex: number) => {
    const start = lineStarts[lineIndex] ?? 0;
    return [start, start + (lines[lineIndex]?.length ?? 0)] as const;
  };
  const spans = [
    ...relocateSpan(headerSpan, ...lineRange(0)),
    ...dataRows.flatMap((row, index) =>
      relocateSpan(row.span, ...lineRange(index + MARKDOWN_LINES_BEFORE_FIRST_DATA_ROW)),
    ),
  ];
  const rows = dataRows.map((row) => {
    const rowText = describeRow(header, row.cells);
    return { text: rowText, spans: relocateSpan(row.span, 0, rowText.length) };
  });
  return { table: { text, spans }, rows };
}

/**
 * Splits a table block into parts that fit `maxCharacters`, never cutting a row and repeating
 * the header row in every part. Block spans are one per row, header first.
 */
export function splitTableBlock(block: ParsedBlock, maxCharacters: number): TablePart[] {
  const [header = [], ...dataCells] = block.tableRows ?? [];
  const [headerSpan, ...dataSpans] = block.spans;
  const dataRows = dataCells.map((cells, index) => ({ cells, span: dataSpans[index] }));

  const parts: TablePart[] = [];
  let group: typeof dataRows = [];
  for (const row of dataRows) {
    const candidate = renderTableAsMarkdown([header, ...[...group, row].map((r) => r.cells)]);
    if (group.length > 0 && candidate.length > maxCharacters) {
      parts.push(renderTablePart(header, headerSpan, group));
      group = [];
    }
    group.push(row);
  }
  parts.push(renderTablePart(header, headerSpan, group));
  return parts;
}
