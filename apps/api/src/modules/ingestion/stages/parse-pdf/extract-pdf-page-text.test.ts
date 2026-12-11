import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";
import { createTestPdf } from "../../../../testing/create-test-pdf.js";
import { extractPdfPageText } from "./extract-pdf-page-text.js";

const READABLE_PAGE = { runs: [{ text: "Readable text on this page.", x: 72, top: 100 }] };

/** Points the second entry of the page tree at an object that doesn't exist. */
function breakSecondPageReference(pdf: Uint8Array): Uint8Array {
  const source = Buffer.from(pdf).toString("latin1");
  const broken = source.replace(/\/Kids \[ (\d+) 0 R \d+ 0 R \]/, "/Kids [ $1 0 R 9999 0 R ]");
  return new Uint8Array(Buffer.from(broken, "latin1"));
}

describe("extractPdfPageText", () => {
  it("leaves the caller's bytes untouched", async () => {
    const pdf = await createTestPdf([READABLE_PAGE]);
    const byteLength = pdf.byteLength;
    await extractPdfPageText(pdf);
    expect(pdf.byteLength).toBe(byteLength);
  });

  it("reports a page that can't be read as an unreadable PDF, not a retryable error", async () => {
    const pdf = breakSecondPageReference(await createTestPdf([READABLE_PAGE, READABLE_PAGE]));
    await expect(extractPdfPageText(pdf)).rejects.toMatchObject({
      code: "PDF_UNREADABLE",
      isPermanent: true,
    });
  });

  it("reads Japanese text set in a font that relies on a predefined character map", async () => {
    const pdf = await readFile(
      new URL("./__fixtures__/japanese-predefined-cmap.pdf", import.meta.url),
    );
    const [page] = await extractPdfPageText(new Uint8Array(pdf));
    expect(page?.items.map((item) => item.text).join("")).toContain("日本語テキスト");
  });
});
