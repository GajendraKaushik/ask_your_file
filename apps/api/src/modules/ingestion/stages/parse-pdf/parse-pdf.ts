import { IngestionError } from "../../ingestion-error.js";
import type { ParsedDocument } from "../../parsed-document.js";
import { buildParsedBlocks } from "./build-parsed-blocks.js";
import { extractPdfPageText } from "./extract-pdf-page-text.js";
import { createHeadingLevelLookup, findBodyFontSize } from "./find-heading-levels.js";
import { groupTextItemsIntoLines } from "./group-text-items-into-lines.js";
import type { PdfPageText } from "./pdf-text-types.js";
import { removeRepeatedHeadersAndFooters } from "./remove-repeated-headers-and-footers.js";
import { splitTextColumns } from "./split-text-columns.js";

/** A page with fewer characters than this is treated as an image (scanned) page. */
const MIN_TEXT_CHARACTERS_PER_PAGE = 20;
/** More than this share of scanned pages means the document can't be read without OCR. */
const MAX_SCANNED_PAGE_SHARE = 0.5;

function countCharacters(page: PdfPageText): number {
  return page.items.reduce((total, item) => total + item.text.trim().length, 0);
}

/**
 * Reads a PDF into headings, paragraphs and tables with page positions. Scanned, encrypted,
 * damaged or oversized PDFs fail with a permanent, user-facing reason.
 */
export async function parsePdf(pdfBytes: Uint8Array): Promise<ParsedDocument> {
  const pages = await extractPdfPageText(pdfBytes);
  const scannedPageNumbers = pages
    .filter((page) => countCharacters(page) < MIN_TEXT_CHARACTERS_PER_PAGE)
    .map((page) => page.pageNumber);
  if (pages.length === 0 || scannedPageNumbers.length / pages.length > MAX_SCANNED_PAGE_SHARE) {
    throw new IngestionError("PDF_NO_TEXT_LAYER", true);
  }

  const pagesWithLines = pages.map((page) =>
    splitTextColumns({
      pageNumber: page.pageNumber,
      width: page.width,
      height: page.height,
      lines: groupTextItemsIntoLines(page),
    }),
  );
  const contentPages = removeRepeatedHeadersAndFooters(pagesWithLines);
  const allLines = contentPages.flatMap((page) => page.lines);
  const headingLevelOf = createHeadingLevelLookup(allLines, findBodyFontSize(allLines));
  const blocks = buildParsedBlocks(contentPages, headingLevelOf);
  if (blocks.length === 0) throw new IngestionError("DOCUMENT_HAS_NO_TEXT", true);

  return { pageCount: pages.length, blocks, scannedPageNumbers };
}
