import { createRequire } from "node:module";
import path from "node:path";
import { MAX_PDF_PAGES } from "@cwyd/shared";
import { getDocument, OPS, VerbosityLevel } from "pdfjs-dist/legacy/build/pdf.mjs";
import type { TextItem } from "pdfjs-dist/types/src/display/api.js";
import { IngestionError } from "../../ingestion-error.js";
import { partitionHiddenText } from "./partition-hidden-text.js";
import type { PdfPageText, PositionedTextItem } from "./pdf-text-types.js";
import { readPageOperators } from "./read-page-operators.js";

/** pdf.js needs Adobe's character maps to read CJK fonts that don't embed their own. */
const PDFJS_CMAP_DIRECTORY = `${path.dirname(
  createRequire(import.meta.url).resolve("pdfjs-dist/package.json"),
)}/cmaps/`;

const IMAGE_PAINTING_OPERATORS = new Set<number>([
  OPS.paintImageXObject,
  OPS.paintInlineImageXObject,
  OPS.paintImageMaskXObject,
  OPS.paintImageXObjectRepeat,
  OPS.paintImageMaskXObjectRepeat,
]);

interface PdfViewport {
  width: number;
  height: number;
  convertToViewportPoint(x: number, y: number): number[];
}

function isTextItem(item: unknown): item is TextItem {
  return typeof item === "object" && item !== null && "str" in item && "transform" in item;
}

function toUnitVector(x: number, y: number, fallback: readonly [number, number]): [number, number] {
  const length = Math.hypot(x, y);
  return length === 0 ? [...fallback] : [x / length, y / length];
}

/**
 * Maps a pdf.js text item to a box in displayed-page coordinates (top-left origin). The box is
 * built along the text's own baseline and up directions, then all four corners go through the
 * viewport, so rotated text and rotated pages both get the box the reader sees.
 */
function toPositionedTextItem(item: TextItem, viewport: PdfViewport): PositionedTextItem {
  const [scaleX = 0, skewY = 0, skewX = 0, scaleY = 0, originX = 0, originY = 0] = item.transform;
  const fontSize = Math.hypot(skewX, scaleY) || Math.hypot(scaleX, skewY) || item.height;
  const [baselineX, baselineY] = toUnitVector(scaleX, skewY, [1, 0]);
  const [upX, upY] = toUnitVector(skewX, scaleY, [-baselineY, baselineX]);
  const corners = [
    [originX, originY],
    [originX + baselineX * item.width, originY + baselineY * item.width],
    [originX + upX * fontSize, originY + upY * fontSize],
    [
      originX + baselineX * item.width + upX * fontSize,
      originY + baselineY * item.width + upY * fontSize,
    ],
  ].map(([x = 0, y = 0]) => viewport.convertToViewportPoint(x, y));
  const xs = corners.map(([x = 0]) => x);
  const ys = corners.map(([, y = 0]) => y);
  return {
    text: item.str.normalize("NFKC"),
    x: Math.min(...xs),
    top: Math.min(...ys),
    width: Math.max(...xs) - Math.min(...xs),
    height: Math.max(...ys) - Math.min(...ys),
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

/**
 * Reads each page's text items. The caller's bytes are copied into a plain Uint8Array, because pdf.js takes
 * ownership and rejects a Node Buffer, whose slice() returns another Buffer.
 */
export async function extractPdfPageText(pdfBytes: Uint8Array): Promise<PdfPageText[]> {
  const loadingTask = getDocument({
    data: new Uint8Array(pdfBytes),
    cMapUrl: PDFJS_CMAP_DIRECTORY,
    cMapPacked: true,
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
      const operators = await page.getOperatorList();
      const paintsImages = operators.fnArray.some((operator) =>
        IMAGE_PAINTING_OPERATORS.has(operator),
      );
      const box = { width: viewport.width, height: viewport.height };
      const partitioned = partitionHiddenText(items, readPageOperators(operators, box), box);
      pages.push({
        pageNumber,
        width: viewport.width,
        height: viewport.height,
        items: partitioned.visibleItems,
        hiddenTexts: partitioned.hiddenTexts,
        paintsImages,
      });
      page.cleanup();
    }
    return pages;
  } catch (error) {
    throw toPdfReadError(error);
  } finally {
    await loadingTask.destroy();
  }
}
