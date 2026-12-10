import { createRequire } from "node:module";
import path from "node:path";
import { MAX_PDF_PAGES } from "@cwyd/shared";
import { getDocument, VerbosityLevel } from "pdfjs-dist/legacy/build/pdf.mjs";
import type { TextItem } from "pdfjs-dist/types/src/display/api.js";
import { IngestionError } from "../../ingestion-error.js";
import type { PdfPageText, PositionedTextItem } from "./pdf-text-types.js";

/** pdf.js needs Adobe's character maps to read CJK fonts that don't embed their own. */
const PDFJS_CMAP_DIRECTORY = `${path.dirname(
  createRequire(import.meta.url).resolve("pdfjs-dist/package.json"),
)}/cmaps/`;

interface PdfViewport {
  width: number;
  height: number;
  convertToViewportPoint(x: number, y: number): number[];
}

function isTextItem(item: unknown): item is TextItem {
  return typeof item === "object" && item !== null && "str" in item && "transform" in item;
}

/**
 * Maps a pdf.js text item to a box in displayed-page coordinates (top-left origin). Converting
 * two opposite corners through the viewport also handles rotated pages.
 */
function toPositionedTextItem(item: TextItem, viewport: PdfViewport): PositionedTextItem {
  const [scaleX = 0, skewY = 0, skewX = 0, scaleY = 0, originX = 0, originY = 0] = item.transform;
  const fontSize = Math.hypot(skewX, scaleY) || Math.hypot(scaleX, skewY) || item.height;
  const [cornerX1 = 0, cornerY1 = 0] = viewport.convertToViewportPoint(originX, originY);
  const [cornerX2 = 0, cornerY2 = 0] = viewport.convertToViewportPoint(
    originX + item.width,
    originY + fontSize,
  );
  return {
    text: item.str.normalize("NFKC"),
    x: Math.min(cornerX1, cornerX2),
    top: Math.min(cornerY1, cornerY2),
    width: Math.abs(cornerX2 - cornerX1),
    height: Math.abs(cornerY2 - cornerY1),
    fontSize,
  };
}

/** pdf.js reports problems by exception name; each maps to a message the user can act on. */
function toPdfReadError(error: unknown): IngestionError {
  if (error instanceof IngestionError) return error;
  const name = error instanceof Error ? error.name : "";
  const code = name === "PasswordException" ? "PDF_PASSWORD_PROTECTED" : "PDF_UNREADABLE";
  return new IngestionError(code, true, { cause: error, internalDetail: name || "unknown" });
}

/** Reads each page's text items. The caller's bytes are copied, because pdf.js takes ownership. */
export async function extractPdfPageText(pdfBytes: Uint8Array): Promise<PdfPageText[]> {
  const loadingTask = getDocument({
    data: pdfBytes.slice(),
    cMapUrl: PDFJS_CMAP_DIRECTORY,
    cMapPacked: true,
    isEvalSupported: false,
    disableFontFace: true,
    verbosity: VerbosityLevel.ERRORS,
  });
  const pdf = await loadingTask.promise.catch((error: unknown) => {
    throw toPdfReadError(error);
  });

  try {
    if (pdf.numPages > MAX_PDF_PAGES) throw new IngestionError("PDF_TOO_MANY_PAGES", true);
    const pages: PdfPageText[] = [];
    for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
      const page = await pdf.getPage(pageNumber);
      const viewport = page.getViewport({ scale: 1 });
      const content = await page.getTextContent();
      const items = content.items
        .filter(isTextItem)
        .filter((item) => item.str.trim().length > 0)
        .map((item) => toPositionedTextItem(item, viewport));
      pages.push({ pageNumber, width: viewport.width, height: viewport.height, items });
      page.cleanup();
    }
    return pages;
  } catch (error) {
    throw toPdfReadError(error);
  } finally {
    await loadingTask.destroy();
  }
}
