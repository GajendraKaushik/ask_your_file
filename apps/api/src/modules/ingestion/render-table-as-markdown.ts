function toMarkdownCell(cell: string): string {
  return cell.replace(/\|/g, "\\|").replace(/\s+/g, " ").trim();
}

function toMarkdownRow(cells: string[]): string {
  return `| ${cells.map(toMarkdownCell).join(" | ")} |`;
}

/** Renders rows (header first) as a Markdown table; short rows are padded with empty cells. */
export function renderTableAsMarkdown(rows: string[][]): string {
  const columnCount = Math.max(0, ...rows.map((row) => row.length));
  const paddedRows = rows.map((row) => [
    ...row,
    ...Array<string>(columnCount - row.length).fill(""),
  ]);
  const [header = [], ...body] = paddedRows;
  const separator = `| ${Array<string>(columnCount).fill("---").join(" | ")} |`;
  return [toMarkdownRow(header), separator, ...body.map(toMarkdownRow)].join("\n");
}
