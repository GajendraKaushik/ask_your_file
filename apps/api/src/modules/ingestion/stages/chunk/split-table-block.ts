import { computeLineRanges } from "../../line-ranges.js";
import type { ParsedBlock, SourceSpan } from "../../parsed-document.js";
import { renderTableAsMarkdown } from "../../render-table-as-markdown.js";
import type { LocatedText } from "./located-text.js";

/** A Markdown table and its row units. A row too large for any table has `table: null`. */
interface TablePart {
  table: LocatedText | null;
  rows: LocatedText[];
}

interface DataRow {
  cells: string[];
  span: SourceSpan | undefined;
}

/** Lines of the Markdown table before its first data row: the header and the separator. */
const LINES_BEFORE_FIRST_DATA_ROW = 2;

/** "Header: value | Header: value", with cells past the header named by position. */
function describeRow(header: string[], cells: string[]): string {
  const width = Math.max(header.length, cells.length);
  return Array.from({ length: width }, (_, index) => {
    const label = header[index]?.trim() || `Column ${index + 1}`;
    return `${label}: ${cells[index] ?? ""}`;
  }).join(" | ");
}

function toRowUnits(header: string[], rows: DataRow[]): LocatedText[] {
  return rows.map((row) => {
    const text = describeRow(header, row.cells);
    const spans = row.span ? [{ ...row.span, charStart: 0, charEnd: text.length }] : [];
    return { text, spans };
  });
}

/** A Markdown table of the given rows, with a source box per header and data line. */
function renderTablePart(
  header: string[],
  headerSpan: SourceSpan | undefined,
  rows: DataRow[],
): TablePart {
  const text = renderTableAsMarkdown([header, ...rows.map((row) => row.cells)]);
  const lineRanges = computeLineRanges(text);
  const spanOn = (span: SourceSpan | undefined, lineIndex: number): SourceSpan[] => {
    const range = lineRanges[lineIndex];
    return span && range ? [{ ...span, charStart: range.start, charEnd: range.end }] : [];
  };
  const spans = [
    ...spanOn(headerSpan, 0),
    ...rows.flatMap((row, index) => spanOn(row.span, index + LINES_BEFORE_FIRST_DATA_ROW)),
  ];
  return { table: { text, spans }, rows: toRowUnits(header, rows) };
}

/**
 * Splits a table block into parts that fit `maxCharacters`. Rows are never cut, the header is
 * repeated in every part, and empty rows are dropped. A row that fits no table on its own is
 * returned without a table so the chunker can split its text instead.
 */
export function splitTableBlock(block: ParsedBlock, maxCharacters: number): TablePart[] {
  const [header = [], ...dataCells] = block.tableRows ?? [];
  if (dataCells.length === 0) return [];
  const [headerSpan, ...dataSpans] = block.spans;
  const dataRows = dataCells
    .map((cells, index) => ({ cells, span: dataSpans[index] }))
    .filter((row) => row.cells.some((cell) => cell.trim().length > 0));
  const fitsTable = (rows: DataRow[]) =>
    renderTableAsMarkdown([header, ...rows.map((row) => row.cells)]).length <= maxCharacters;

  const parts: TablePart[] = [];
  let group: DataRow[] = [];
  const closeGroup = () => {
    if (group.length > 0) parts.push(renderTablePart(header, headerSpan, group));
    group = [];
  };
  for (const row of dataRows) {
    if (!fitsTable([row])) {
      closeGroup();
      parts.push({ table: null, rows: toRowUnits(header, [row]) });
      continue;
    }
    if (group.length > 0 && !fitsTable([...group, row])) closeGroup();
    group.push(row);
  }
  closeGroup();
  return parts;
}
