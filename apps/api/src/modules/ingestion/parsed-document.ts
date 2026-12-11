/** A page-relative box (0–1, origin top-left) and the characters of its block that it covers. */
export interface SourceSpan {
  pageNumber: number;
  x: number;
  y: number;
  width: number;
  height: number;
  charStart: number;
  charEnd: number;
}

export type ParsedBlockKind = "heading" | "paragraph" | "table";

export interface ParsedBlock {
  kind: ParsedBlockKind;
  text: string;
  pageStart: number;
  pageEnd: number;
  /** 1 is the most prominent heading; null for paragraphs and tables. */
  headingLevel: number | null;
  /** Rows of cells, header first; null unless kind is "table". */
  tableRows: string[][] | null;
  spans: SourceSpan[];
}

export interface HiddenTextRun {
  pageNumber: number;
  text: string;
}

/** The common output of every parser (PDF, DOCX, text), consumed by the chunker. */
export interface ParsedDocument {
  pageCount: number;
  blocks: ParsedBlock[];
  /** Pages that had (almost) no selectable text, e.g. scanned images. */
  scannedPageNumbers: number[];
  /** Text hidden from the reader. Never chunked or indexed; the trust scan classifies it. */
  hiddenTextRuns: HiddenTextRun[];
}
