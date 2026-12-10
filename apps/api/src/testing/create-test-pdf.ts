import { PDFDocument, StandardFonts, degrees } from "pdf-lib";

export interface TestTextRun {
  text: string;
  x: number;
  /** Distance of the text baseline from the top of the page, in points. */
  top: number;
  size?: number;
  /** Rotates the text counter-clockwise, e.g. 90 to read upright on a page with rotation 90. */
  textRotation?: 0 | 90 | 180 | 270;
}

export interface TestPage {
  runs: TestTextRun[];
  rotation?: 0 | 90 | 180 | 270;
}

const LETTER_WIDTH = 612;
const LETTER_HEIGHT = 792;
const DEFAULT_FONT_SIZE = 11;

/**
 * Builds a real PDF in memory so parser tests run against pdf.js, not hand-written fakes. Objects
 * are written uncompressed so a test can damage a specific one.
 */
export async function createTestPdf(pages: TestPage[]): Promise<Uint8Array> {
  const document = await PDFDocument.create();
  const font = await document.embedFont(StandardFonts.Helvetica);
  for (const testPage of pages) {
    const page = document.addPage([LETTER_WIDTH, LETTER_HEIGHT]);
    if (testPage.rotation) page.setRotation(degrees(testPage.rotation));
    for (const run of testPage.runs) {
      page.drawText(run.text, {
        x: run.x,
        y: LETTER_HEIGHT - run.top,
        size: run.size ?? DEFAULT_FONT_SIZE,
        font,
        rotate: degrees(run.textRotation ?? 0),
      });
    }
  }
  return document.save({ useObjectStreams: false });
}
