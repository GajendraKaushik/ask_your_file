import { IngestionError } from "../../ingestion-error.js";
import type { ParsedDocument } from "../../parsed-document.js";
import { buildParsedBlocks } from "./build-parsed-blocks.js";
import { extractPdfPageText } from "./extract-pdf-page-text.js";
import { createHeadingLevelLookup } from "./create-heading-level-lookup.js";
import { groupTextItemsIntoLines } from "./group-text-items-into-lines.js";
import { isInEdgeZone } from "./edge-zone.js";
import type { PdfPageLines } from "./pdf-text-types.js";
import { removeRepeatedHeadersAndFooters } from "./remove-repeated-headers-and-footers.js";
import { splitTextColumns } from "./split-text-columns.js";

/** A page with fewer content characters than this has no real text of its own. */
const MIN_TEXT_CHARACTERS_PER_PAGE = 20;
/** More than this share of scanned pages means the document can't be read without OCR. */
const MAX_SCANNED_PAGE_SHARE = 0.5;

/** Characters outside the header and footer zones, so a text stamp on a scan doesn't count. */
function countBodyCharacters(page: PdfPageLines): number {
  return page.lines
    .filter((line) => !isInEdgeZone(line, page.height))
    .reduce((total, line) => total + line.text.trim().length, 0);
}

/**
 * A scanned page is a picture with little or no body text. A page with neither text nor a
 * picture is simply blank and doesn't count.
 */
function isScannedPage(page: PdfPageLines): boolean {
  return page.paintsImages && countBodyCharacters(page) < MIN_TEXT_CHARACTERS_PER_PAGE;
}

/**
 * Reads a PDF into headings, paragraphs and tables with page positions. Scanned, encrypted,
 * damaged or oversized PDFs fail with a permanent, user-facing reason.
 */
export async function parsePdf(pdfBytes: Uint8Array): Promise<ParsedDocument> {
  const pages = await extractPdfPageText(pdfBytes);
  const pagesWithLines = pages.map((page) =>
    splitTextColumns({
      pageNumber: page.pageNumber,
      width: page.width,
      height: page.height,
      lines: groupTextItemsIntoLines(page),
      paintsImages: page.paintsImages,
    }),
  );
  const scannedPageNumbers = pagesWithLines.filter(isScannedPage).map((page) => page.pageNumber);
  if (pages.length === 0 || scannedPageNumbers.length / pages.length > MAX_SCANNED_PAGE_SHARE) {
    throw new IngestionError("PDF_NO_TEXT_LAYER", true);
  }

  const contentPages = removeRepeatedHeadersAndFooters(pagesWithLines);
  const allLines = contentPages.flatMap((page) => page.lines);
  const headingLevelOf = createHeadingLevelLookup(allLines);
  const blocks = buildParsedBlocks(contentPages, headingLevelOf);
  if (blocks.length === 0) {
    throw new IngestionError(
      scannedPageNumbers.length > 0 ? "PDF_NO_TEXT_LAYER" : "DOCUMENT_HAS_NO_TEXT",
      true,
    );
  }

  const hiddenTextRuns = pages.flatMap((page) =>
    page.hiddenTexts.map((text) => ({ pageNumber: page.pageNumber, text })),
  );
  return {
    pageCount: pages.length,
    blocks,
    scannedPageNumbers,
    hiddenTextRuns,
  };
}
