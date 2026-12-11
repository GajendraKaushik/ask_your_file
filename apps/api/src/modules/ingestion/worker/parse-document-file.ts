import type { SupportedMimeType } from "@cwyd/shared";
import { IngestionError } from "../ingestion-error.js";
import type { ParsedDocument } from "../parsed-document.js";
import { parsePdf } from "../stages/parse-pdf/parse-pdf.js";

/** Dispatches a verified file to its parser. Formats without a parser yet fail permanently. */
export function parseDocumentFile(
  mimeType: SupportedMimeType,
  fileBytes: Buffer,
): Promise<ParsedDocument> {
  if (mimeType === "application/pdf") return parsePdf(fileBytes);
  throw new IngestionError("UNSUPPORTED_FILE_TYPE", true, {
    internalDetail: `no parser for ${mimeType}`,
  });
}
