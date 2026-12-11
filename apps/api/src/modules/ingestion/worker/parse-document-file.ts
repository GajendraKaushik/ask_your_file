import { DOCX_MIME_TYPE, type SupportedMimeType } from "@cwyd/shared";
import { IngestionError } from "../ingestion-error.js";
import type { ParsedDocument } from "../parsed-document.js";
import { parseDocx } from "../stages/parse-docx/parse-docx.js";
import { parsePdf } from "../stages/parse-pdf/parse-pdf.js";
import { parsePlainText } from "../stages/parse-text/parse-plain-text.js";

/** Dispatches a verified file to its parser. Every supported format has one. */
export function parseDocumentFile(
  mimeType: SupportedMimeType,
  fileBytes: Buffer,
): Promise<ParsedDocument> {
  switch (mimeType) {
    case "application/pdf":
      return parsePdf(fileBytes);
    case DOCX_MIME_TYPE:
      return parseDocx(fileBytes);
    case "text/plain":
      return Promise.resolve(parsePlainText(fileBytes, "text"));
    case "text/markdown":
      return Promise.resolve(parsePlainText(fileBytes, "markdown"));
    default:
      throw new IngestionError("UNSUPPORTED_FILE_TYPE", true, {
        internalDetail: `no parser for ${mimeType}`,
      });
  }
}
