import type { ParsedDocument } from "../../parsed-document.js";
import { assertDocxExpansionIsSafe } from "./check-docx-expansion.js";
import { convertDocxToHtml } from "./convert-docx-to-html.js";
import { parseDocxHtml } from "./parse-docx-html.js";

/** Reads a .docx into headings, paragraphs and tables, in document order. */
export async function parseDocx(docxBytes: Buffer): Promise<ParsedDocument> {
  assertDocxExpansionIsSafe(docxBytes);
  return parseDocxHtml(await convertDocxToHtml(docxBytes));
}
