import mammoth from "mammoth";
import { IngestionError } from "../../ingestion-error.js";

/**
 * Images are replaced by an empty source. The chunker never reads them, so their bytes are never
 * encoded into the HTML.
 */
const DROP_IMAGE_SOURCES = mammoth.images.imgElement(async () => ({ src: "" }));

/**
 * Converts a .docx into HTML, keeping headings, paragraphs and tables. A file that isn't a
 * readable Word document is a permanent failure with its own user-facing reason.
 */
export async function convertDocxToHtml(docxBytes: Buffer): Promise<string> {
  try {
    const { value } = await mammoth.convertToHtml(
      { buffer: docxBytes },
      { convertImage: DROP_IMAGE_SOURCES },
    );
    return value;
  } catch (error) {
    throw new IngestionError("DOCX_UNREADABLE", true, {
      cause: error,
      internalDetail: "mammoth failed",
    });
  }
}
