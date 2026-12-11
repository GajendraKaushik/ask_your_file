import { describe, expect, it } from "vitest";
import type { ParsedBlock, ParsedDocument } from "../../parsed-document.js";
import { createTestPdf } from "../../../../testing/create-test-pdf.js";
import { parsePdf } from "../parse-pdf/parse-pdf.js";
import { chunkParsedDocument } from "./chunk-parsed-document.js";

function paragraph(text: string, pageStart = 1): ParsedBlock {
  return {
    kind: "paragraph",
    text,
    pageStart,
    pageEnd: pageStart,
    headingLevel: null,
    tableRows: null,
    spans: [],
  };
}

function heading(text: string, headingLevel: number): ParsedBlock {
  return { ...paragraph(text), kind: "heading", headingLevel };
}

function documentOf(blocks: ParsedBlock[]): ParsedDocument {
  return { pageCount: 1, blocks, scannedPageNumbers: [] };
}

/** Numbered sentences, so the text repeated between chunks can be checked exactly. */
function numberedSentences(count: number): string {
  return Array.from(
    { length: count },
    (_, index) => `Sentence ${index} says a refund request number ${index} is answered quickly.`,
  ).join(" ");
}

describe("chunkParsedDocument", () => {
  it("keeps short paragraphs of one section together under their heading path", () => {
    const chunks = chunkParsedDocument(
      documentOf([
        heading("Policy", 1),
        heading("Refunds", 2),
        paragraph("Customers may ask for a refund."),
        paragraph("Refunds go to the original card."),
      ]),
    );
    expect(chunks).toHaveLength(1);
    expect(chunks[0]).toMatchObject({
      kind: "text",
      headingPath: "Policy > Refunds",
      content: "Customers may ask for a refund.\n\nRefunds go to the original card.",
    });
  });

  it("starts a new chunk and a new path at each heading", () => {
    const chunks = chunkParsedDocument(
      documentOf([
        heading("Policy", 1),
        heading("Refunds", 2),
        paragraph("Refund text."),
        heading("Shipping", 2),
        paragraph("Shipping text."),
      ]),
    );
    expect(chunks.map((chunk) => chunk.headingPath)).toEqual(["Policy > Refunds", "Policy > Shipping"]);
  });

  it("splits a long paragraph at sentence ends, overlapping consecutive chunks", () => {
    const chunks = chunkParsedDocument(documentOf([paragraph(numberedSentences(90))]));
    expect(chunks.length).toBeGreaterThan(2);
    for (const chunk of chunks) {
      expect(chunk.content.length).toBeLessThanOrEqual(2400);
      expect(chunk.content.endsWith(".")).toBe(true);
    }
    const [first, second] = chunks;
    const lastSentenceOfFirst = first?.content.split(/(?<=\.) /).at(-1) ?? "missing";
    expect(second?.content.includes(lastSentenceOfFirst)).toBe(true);
    expect(second?.content.startsWith(lastSentenceOfFirst)).toBe(false);
  });

  it("never emits empty chunks or a chunk made only of repeated overlap", () => {
    const chunks = chunkParsedDocument(
      documentOf([paragraph(numberedSentences(30)), heading("Next", 1), paragraph("End.")]),
    );
    expect(chunks.every((chunk) => chunk.content.trim().length > 0)).toBe(true);
    expect(new Set(chunks.map((chunk) => chunk.content)).size).toBe(chunks.length);
  });

  it("keeps a table whole and adds one row unit per data row pointing back to it", async () => {
    const pdf = await createTestPdf([
      {
        runs: [
          { text: "Plan", x: 72, top: 100 },
          { text: "Monthly fee", x: 250, top: 100 },
          { text: "Gold", x: 72, top: 115 },
          { text: "$40", x: 250, top: 115 },
          { text: "Silver", x: 72, top: 130 },
          { text: "$25", x: 250, top: 130 },
        ],
      },
    ]);
    const chunks = chunkParsedDocument(await parsePdf(pdf));
    const table = chunks.find((chunk) => chunk.kind === "table");
    const rows = chunks.filter((chunk) => chunk.kind === "table_row");

    expect(table?.content).toContain("| Plan | Monthly fee |");
    expect(rows.map((row) => row.content)).toEqual([
      "Plan: Gold | Monthly fee: $40",
      "Plan: Silver | Monthly fee: $25",
    ]);
    expect(rows.every((row) => row.parentChunkIndex === table?.chunkIndex)).toBe(true);
  });

  it("repeats the header row in every part of a table too big for one chunk", () => {
    const header = ["Item", "Description"];
    const dataRows = Array.from({ length: 80 }, (_, index) => [
      `Item ${index}`,
      "A fairly long description that makes every row of this table take real space.",
    ]);
    const table: ParsedBlock = {
      ...paragraph(""),
      kind: "table",
      text: "x",
      tableRows: [header, ...dataRows],
    };
    const tableChunks = chunkParsedDocument(documentOf([table])).filter(
      (chunk) => chunk.kind === "table",
    );
    expect(tableChunks.length).toBeGreaterThan(1);
    for (const chunk of tableChunks) {
      expect(chunk.content.startsWith("| Item | Description |\n| --- | --- |")).toBe(true);
    }
  });

  it("keeps every span pointing at the exact characters of its line", async () => {
    const pdf = await createTestPdf([
      {
        runs: [
          { text: "First line of the paragraph that is long enough", x: 72, top: 100 },
          { text: "second line continues the same paragraph here.", x: 72, top: 114 },
        ],
      },
    ]);
    const [chunk] = chunkParsedDocument(await parsePdf(pdf));
    const spanTexts = (chunk?.spans ?? []).map((span) =>
      chunk?.content.slice(span.charStart, span.charEnd),
    );
    expect(spanTexts).toEqual([
      "First line of the paragraph that is long enough",
      "second line continues the same paragraph here.",
    ]);
  });
});
