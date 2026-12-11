import { readFile } from "node:fs/promises";
import { MAX_PDF_PAGES } from "@cwyd/shared";
import { describe, expect, it } from "vitest";
import { createTestPdf, type TestPage } from "../../../../testing/create-test-pdf.js";
import { parsePdf } from "./parse-pdf.js";

function policyPage(pageNumber: number): TestPage {
  return {
    runs: [
      { text: "ACME Corp - Internal", x: 72, top: 30, size: 9 },
      {
        text: pageNumber === 1 ? "Refund Policy" : `Section ${pageNumber}`,
        x: 72,
        top: 100,
        size: 20,
      },
      { text: "Customers may request a full refund within thirty days of pur-", x: 72, top: 140 },
      { text: "chase. Refunds are issued to the original payment method.", x: 72, top: 154 },
      { text: "A second paragraph starts after a gap.", x: 72, top: 190 },
      { text: "Plan", x: 72, top: 240 },
      { text: "Monthly fee", x: 250, top: 240 },
      { text: "Data cap", x: 420, top: 240 },
      { text: "Gold", x: 72, top: 255 },
      { text: "$40", x: 250, top: 255 },
      { text: "50 GB", x: 420, top: 255 },
      { text: "Silver", x: 72, top: 270 },
      { text: "$25", x: 250, top: 270 },
      { text: "20 GB", x: 420, top: 270 },
      { text: `Page ${pageNumber} of 3`, x: 280, top: 770, size: 9 },
    ],
  };
}

async function parsePolicyDocument() {
  return parsePdf(await createTestPdf([policyPage(1), policyPage(2), policyPage(3)]));
}

describe("parsePdf", () => {
  it("reads a PDF handed over as a Node Buffer, as an upload arrives", async () => {
    const pdfBytes = await createTestPdf([policyPage(1), policyPage(2), policyPage(3)]);
    const parsed = await parsePdf(Buffer.from(pdfBytes));
    expect(parsed.pageCount).toBe(3);
  });

  it("reads headings, paragraphs and tables in order with page numbers", async () => {
    const parsed = await parsePolicyDocument();
    const firstPage = parsed.blocks.filter((block) => block.pageStart === 1);

    expect(parsed.pageCount).toBe(3);
    expect(firstPage.map((block) => block.kind)).toEqual([
      "heading",
      "paragraph",
      "paragraph",
      "table",
    ]);
    expect(firstPage[0]).toMatchObject({ text: "Refund Policy", headingLevel: 1 });
  });

  it("re-joins words hyphenated across a line break", async () => {
    const parsed = await parsePolicyDocument();
    expect(parsed.blocks[1]?.text).toContain("thirty days of purchase. Refunds");
  });

  it("keeps each line's span on exactly that line's characters after re-joining", async () => {
    const paragraph = (await parsePolicyDocument()).blocks[1];
    const spanTexts = (paragraph?.spans ?? []).map((span) =>
      paragraph?.text.slice(span.charStart, span.charEnd),
    );
    expect(spanTexts).toEqual([
      "Customers may request a full refund within thirty days of pur",
      "chase. Refunds are issued to the original payment method.",
    ]);
  });

  it("continues a sentence that runs over a page break", async () => {
    const pdf = await createTestPdf([
      { runs: [{ text: "The warranty covers parts and labour for two", x: 72, top: 700 }] },
      { runs: [{ text: "years from the date of delivery to the buyer.", x: 72, top: 100 }] },
    ]);
    const [paragraph, ...rest] = (await parsePdf(pdf)).blocks;
    expect(rest).toHaveLength(0);
    expect(paragraph).toMatchObject({
      text: "The warranty covers parts and labour for two years from the date of delivery to the buyer.",
      pageStart: 1,
      pageEnd: 2,
    });
  });

  it("renders a table as Markdown with its header row", async () => {
    const table = (await parsePolicyDocument()).blocks.find((block) => block.kind === "table");
    expect(table?.text).toBe(
      [
        "| Plan | Monthly fee | Data cap |",
        "| --- | --- | --- |",
        "| Gold | $40 | 50 GB |",
        "| Silver | $25 | 20 GB |",
      ].join("\n"),
    );
    expect(table?.tableRows?.[1]).toEqual(["Gold", "$40", "50 GB"]);
  });

  it("reads a spec sheet whose headers are centred and whose rows leave cells empty", async () => {
    const cellRun = (text: string, columnCentre: number, top: number) => ({
      text,
      x: columnCentre - text.length * 2.6,
      top,
    });
    const rows = [
      ["Model", "Weight", "Notes"],
      ["X100", "1.2 kg", "Compact"],
      ["X200 Pro", "12.75 kg", ""],
      ["Z9", "0.9 kg", "Travel size"],
    ];
    const runs = rows.flatMap((row, rowIndex) =>
      row.flatMap((cell, column) =>
        cell ? [cellRun(cell, 110 + column * 170, 100 + rowIndex * 15)] : [],
      ),
    );
    const [table] = (await parsePdf(await createTestPdf([{ runs }]))).blocks;
    expect(table?.kind).toBe("table");
    expect(table?.tableRows).toEqual(rows);
  });

  it("leaves a numbered list as text instead of turning it into a table", async () => {
    const steps = [
      "Open the settings page.",
      "Choose the plan to cancel.",
      "Confirm in the dialog.",
    ];
    const runs = steps.flatMap((step, index) => [
      { text: `${index + 1}.`, x: 72, top: 100 + index * 15 },
      { text: step, x: 100, top: 100 + index * 15 },
    ]);
    const blocks = (await parsePdf(await createTestPdf([{ runs }]))).blocks;
    expect(blocks.every((block) => block.kind !== "table")).toBe(true);
  });

  it("drops running headers and page-number footers repeated on every page", async () => {
    const allText = (await parsePolicyDocument()).blocks.map((block) => block.text).join("\n");
    expect(allText).not.toContain("ACME Corp - Internal");
    expect(allText).not.toMatch(/Page \d of 3/);
  });

  it("keeps a wrapped heading whole and ignores large numbers when ranking headings", async () => {
    const runs = [
      { text: "98%", x: 72, top: 80, size: 40 },
      { text: "Terms and Conditions for the Premium", x: 72, top: 140, size: 20 },
      { text: "Subscription Service", x: 72, top: 162, size: 20 },
      {
        text: "These terms apply to every premium subscriber from the start date.",
        x: 72,
        top: 200,
      },
      { text: "Billing", x: 72, top: 240, size: 15 },
      {
        text: "Subscribers are billed monthly in advance on the same calendar day.",
        x: 72,
        top: 270,
      },
    ];
    const headings = (await parsePdf(await createTestPdf([{ runs }]))).blocks
      .filter((block) => block.kind === "heading")
      .map((block) => [block.headingLevel, block.text]);
    expect(headings).toEqual([
      [1, "Terms and Conditions for the Premium Subscription Service"],
      [2, "Billing"],
    ]);
  });

  it("keeps a wide table with two columns of prose-length cells as a table", async () => {
    const rows = [
      ["Feature included in the plan", "Description of what this covers"],
      ["Unlimited storage for every user", "Documents are kept as long as the account exists."],
      ["Priority support by email", "Replies are sent within one working day of the request."],
    ];
    const runs = rows.flatMap((row, rowIndex) =>
      row.map((cell, column) => ({
        text: cell,
        x: column === 0 ? 72 : 330,
        top: 100 + rowIndex * 15,
      })),
    );
    const [table] = (await parsePdf(await createTestPdf([{ runs }]))).blocks;
    expect(table?.kind).toBe("table");
    expect(table?.tableRows).toEqual(rows);
  });

  it("rejects a one-page scan whose only text is a repeated stamp in the footer", async () => {
    const pdf = await createTestPdf([
      {
        hasScannedImage: true,
        runs: [{ text: "Scanned by OfficeScan Pro - page 1", x: 72, top: 770, size: 8 }],
      },
    ]);
    await expect(parsePdf(pdf)).rejects.toMatchObject({ code: "PDF_NO_TEXT_LAYER" });
  });

  it("keeps numbered headings at the top of each page", async () => {
    const page = (step: number) => ({
      runs: [
        { text: `Step ${step}`, x: 72, top: 50, size: 16 },
        { text: `Instructions for step ${step} of the setup are written here.`, x: 72, top: 100 },
      ],
    });
    const headings = (await parsePdf(await createTestPdf([page(1), page(2), page(3)]))).blocks
      .filter((block) => block.kind === "heading")
      .map((block) => block.text);
    expect(headings).toEqual(["Step 1", "Step 2", "Step 3"]);
  });

  it("records page-relative boxes that point at each line", async () => {
    const paragraph = (await parsePolicyDocument()).blocks[1];
    expect(paragraph?.spans).toHaveLength(2);
    const [firstLine] = paragraph?.spans ?? [];
    expect(firstLine).toMatchObject({ pageNumber: 1, charStart: 0 });
    expect(firstLine?.x).toBeCloseTo(72 / 612, 2);
    expect(firstLine?.y).toBeGreaterThan(0.15);
    expect(firstLine?.y).toBeLessThan(0.18);
  });

  it("reads a two-column page column by column", async () => {
    const left = [
      "The left column begins the story here and",
      "and finishes the left column paragraph now.",
    ];
    const right = [
      "The right column starts afterwards with more",
      "and closes the article on the right side.",
    ];
    const runs = left.flatMap((text, index) => [
      { text, x: 50, top: 100 + index * 14 },
      { text: right[index] ?? "", x: 320, top: 100 + index * 14 },
    ]);
    const parsed = await parsePdf(await createTestPdf([{ runs }]));
    const text = parsed.blocks.map((block) => block.text).join(" ");
    expect(text.indexOf("finishes the left column")).toBeLessThan(text.indexOf("The right column"));
    expect(parsed.blocks).toHaveLength(2);
  });

  it("reads columns whose baselines don't line up, under a full-width title", async () => {
    const left = [
      "The left column begins the story here and",
      "keeps going with a second line of the text",
      "and finishes the left column paragraph now.",
      "One more left line that the right one lacks.",
    ];
    const right = [
      "The right column starts afterwards with more",
      "words that continue the right side story and",
      "closes the article on the right side here.",
    ];
    const runs = [
      { text: "Quarterly Report", x: 230, top: 60, size: 20 },
      ...left.map((text, index) => ({ text, x: 50, top: 100 + index * 14 })),
      ...right.map((text, index) => ({ text, x: 320, top: 107 + index * 14 })),
    ];
    const blocks = (await parsePdf(await createTestPdf([{ runs }]))).blocks;
    expect(blocks.map((block) => block.text)).toEqual([
      "Quarterly Report",
      left.join(" "),
      right.join(" "),
    ]);
  });

  it("keeps a heading at the top of the right column out of the left column's text", async () => {
    const left = [
      "The left column begins the story here and",
      "keeps going with a second line of the text",
      "and finishes the left column paragraph now.",
    ];
    const right = [
      "The right column starts afterwards with more",
      "words that continue the right side story and",
    ];
    const runs = [
      ...left.map((text, index) => ({ text, x: 50, top: 100 + index * 14 })),
      { text: "Results", x: 320, top: 100, size: 16 },
      ...right.map((text, index) => ({ text, x: 320, top: 122 + index * 14 })),
    ];
    const blocks = (await parsePdf(await createTestPdf([{ runs }]))).blocks;
    expect(blocks.map((block) => [block.kind, block.text])).toEqual([
      ["paragraph", left.join(" ")],
      ["heading", "Results"],
      ["paragraph", right.join(" ")],
    ]);
  });

  it("rejects a mostly scanned PDF as having no text layer", async () => {
    const pdf = await createTestPdf([
      { runs: [], hasScannedImage: true },
      { runs: [], hasScannedImage: true },
      { runs: [{ text: "Only one page has selectable text here.", x: 72, top: 100 }] },
    ]);
    await expect(parsePdf(pdf)).rejects.toMatchObject({
      code: "PDF_NO_TEXT_LAYER",
      isPermanent: true,
    });
  });

  it("recognises scanned pages that carry a repeated text stamp", async () => {
    const stampedScan = (pageNumber: number) => ({
      hasScannedImage: true,
      runs: [{ text: `Scanned by OfficeScan Pro - page ${pageNumber}`, x: 72, top: 770, size: 8 }],
    });
    const pdf = await createTestPdf([stampedScan(1), stampedScan(2), stampedScan(3)]);
    await expect(parsePdf(pdf)).rejects.toMatchObject({ code: "PDF_NO_TEXT_LAYER" });
  });

  it("keeps the text pages of a partly scanned PDF and reports the scanned ones", async () => {
    const pdf = await createTestPdf([
      { runs: [{ text: "Readable text page number one with content.", x: 72, top: 100 }] },
      { runs: [], hasScannedImage: true },
    ]);
    const parsed = await parsePdf(pdf);
    expect(parsed.scannedPageNumbers).toEqual([2]);
    expect(parsed.blocks).toHaveLength(1);
  });

  it("skips blank pages without treating them as scanned", async () => {
    const pdf = await createTestPdf([
      { runs: [{ text: "The only page with any text on it at all.", x: 72, top: 100 }] },
      { runs: [] },
      { runs: [] },
    ]);
    const parsed = await parsePdf(pdf);
    expect(parsed.scannedPageNumbers).toEqual([]);
    expect(parsed.blocks.map((block) => block.text)).toEqual([
      "The only page with any text on it at all.",
    ]);
  });

  it("rejects a PDF whose pages are all blank as having no text", async () => {
    const pdf = await createTestPdf([{ runs: [] }, { runs: [] }]);
    await expect(parsePdf(pdf)).rejects.toMatchObject({ code: "DOCUMENT_HAS_NO_TEXT" });
  });

  it("rejects bytes that are not a readable PDF", async () => {
    await expect(parsePdf(new TextEncoder().encode("%PDF-1.7 truncated"))).rejects.toMatchObject({
      code: "PDF_UNREADABLE",
      isPermanent: true,
    });
  });

  it("rejects a password-protected PDF with a reason the user can act on", async () => {
    const pdf = await readFile(new URL("./__fixtures__/password-protected.pdf", import.meta.url));
    await expect(parsePdf(new Uint8Array(pdf))).rejects.toMatchObject({
      code: "PDF_PASSWORD_PROTECTED",
      isPermanent: true,
    });
  });

  it("rejects a PDF longer than the page limit", async () => {
    const page = { runs: [{ text: "A page of a very long document.", x: 72, top: 100 }] };
    const pdf = await createTestPdf(Array.from({ length: MAX_PDF_PAGES + 1 }, () => page));
    await expect(parsePdf(pdf)).rejects.toMatchObject({ code: "PDF_TOO_MANY_PAGES" });
  });

  it("reads an upright landscape page made by rotating a portrait page", async () => {
    const LETTER_HEIGHT = 792;
    /** On a page rotated 90°, what the reader sees at (left, top) is drawn at (top, left). */
    const uprightRun = (text: string, left: number, top: number) => ({
      text,
      x: top,
      top: LETTER_HEIGHT - left,
      textRotation: 90 as const,
    });
    const cells = [
      ["Plan", "Monthly fee"],
      ["Gold", "$40"],
      ["Silver", "$25"],
    ];
    const pdf = await createTestPdf([
      {
        rotation: 90,
        runs: [
          uprightRun("An introduction line on a landscape page.", 72, 80),
          ...cells.flatMap((row, rowIndex) =>
            row.map((cell, column) => uprightRun(cell, 72 + column * 200, 120 + rowIndex * 15)),
          ),
        ],
      },
    ]);
    const [paragraph, table] = (await parsePdf(pdf)).blocks;

    expect(paragraph?.text).toBe("An introduction line on a landscape page.");
    expect(table?.tableRows).toEqual(cells);
    const [span] = paragraph?.spans ?? [];
    expect(span?.x).toBeCloseTo(72 / LETTER_HEIGHT, 2);
    expect(span?.width).toBeGreaterThan(span?.height ?? 1);
  });
});
