import { describe, expect, it } from "vitest";
import type { ParsedBlock, ParsedDocument } from "../../parsed-document.js";
import { createTestPdf } from "../../../../testing/create-test-pdf.js";
import { parsePdf } from "../parse-pdf/parse-pdf.js";
import { chunkParsedDocument } from "./chunk-parsed-document.js";
import { MAX_CHUNK_CHARACTERS } from "./chunk-size.js";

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
  return {
    pageCount: 1,
    blocks,
    scannedPageNumbers: [],
    hiddenTextRuns: [],
  };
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
    const [sectionText] = chunks.filter((chunk) => chunk.content.includes("Customers"));
    expect(sectionText).toMatchObject({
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
    expect(chunks.map((chunk) => chunk.headingPath)).toEqual([
      "Policy",
      "Policy > Refunds",
      "Policy > Shipping",
    ]);
  });

  it("splits a long paragraph at sentence ends, overlapping consecutive chunks", () => {
    const chunks = chunkParsedDocument(documentOf([paragraph(numberedSentences(90))]));
    expect(chunks.length).toBeGreaterThan(2);
    for (const chunk of chunks) {
      expect(chunk.content.length).toBeLessThanOrEqual(MAX_CHUNK_CHARACTERS);
      expect(chunk.content.endsWith(".")).toBe(true);
    }
    const [first, second] = chunks;
    const repeatedStart = second?.content.slice(0, 40) ?? "missing";
    expect(
      first?.content.endsWith(repeatedStart.slice(0, 20)) || first?.content.includes(repeatedStart),
    ).toBe(true);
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

  it("keeps every chunk within the size cap when an overlap meets a following paragraph", () => {
    const first = "A".repeat(889) + ".";
    const second = Array.from(
      { length: 60 },
      (_, index) => `Bravo sentence ${index} is here.`,
    ).join(" ");
    const chunks = chunkParsedDocument(documentOf([paragraph(first), paragraph(second)]));
    expect(chunks.every((chunk) => chunk.content.length <= MAX_CHUNK_CHARACTERS)).toBe(true);
  });

  it("joins the pieces of one long paragraph with spaces, not paragraph breaks", () => {
    const words = Array.from({ length: 900 }, (_, index) => `w${index}`).join(" ");
    const chunks = chunkParsedDocument(documentOf([paragraph(words)]));
    expect(chunks.length).toBeGreaterThan(1);
    expect(chunks.some((chunk) => chunk.content.includes("\n\n"))).toBe(false);
  });

  it("takes each chunk's pages from the source boxes of its own text", () => {
    const sentence = (text: string, pageNumber: number, charStart: number) => ({
      pageNumber,
      x: 0,
      y: 0,
      width: 1,
      height: 1,
      charStart,
      charEnd: charStart + text.length,
    });
    const firstHalf = Array.from(
      { length: 40 },
      (_, index) => `First page sentence ${index}.`,
    ).join(" ");
    const secondHalf = Array.from(
      { length: 40 },
      (_, index) => `Second page sentence ${index}.`,
    ).join(" ");
    const text = `${firstHalf} ${secondHalf}`;
    const block: ParsedBlock = {
      ...paragraph(text, 1),
      pageEnd: 2,
      spans: [sentence(firstHalf, 1, 0), sentence(secondHalf, 2, firstHalf.length + 1)],
    };
    const chunks = chunkParsedDocument(documentOf([block]));
    expect(chunks.at(-1)?.pageEnd).toBe(2);
    for (const chunk of chunks) {
      const pages = chunk.spans.map((span) => span.pageNumber);
      expect(chunk.pageStart).toBe(Math.min(...pages));
      expect(chunk.pageEnd).toBe(Math.max(...pages));
    }
  });

  it("gives a heading with no body of its own a chunk of its own", () => {
    const chunks = chunkParsedDocument(documentOf([heading("Appendix", 1)]));
    expect(chunks).toHaveLength(1);
    expect(chunks[0]).toMatchObject({ content: "Appendix", headingPath: "Appendix" });
  });

  it("keeps a table row that is too large for one table as its own chunks", () => {
    const table: ParsedBlock = {
      ...paragraph("x"),
      kind: "table",
      text: "x",
      tableRows: [
        ["Item", "Notes"],
        ["Big", "y".repeat(2600)],
      ],
    };
    const chunks = chunkParsedDocument(documentOf([table]));
    expect(chunks.every((chunk) => chunk.content.length <= MAX_CHUNK_CHARACTERS)).toBe(true);
    expect(chunks.some((chunk) => chunk.kind === "table")).toBe(false);
    expect(
      chunks.every((chunk) => chunk.kind === "table_row" && chunk.parentChunkIndex === null),
    ).toBe(true);
  });

  it("skips empty table rows and reads cells past the header by position", () => {
    const table: ParsedBlock = {
      ...paragraph("x"),
      kind: "table",
      text: "x",
      tableRows: [["Item"], ["Pen", "extra"], ["", ""]],
    };
    const rows = chunkParsedDocument(documentOf([table]))
      .filter((chunk) => chunk.kind === "table_row")
      .map((chunk) => chunk.content);
    expect(rows).toEqual(["Item: Pen | Column 2: extra"]);
  });

  it("overlaps consecutive pieces of one long paragraph", () => {
    const words = Array.from({ length: 2500 }, (_, index) => `w${index}`).join(" ");
    const chunks = chunkParsedDocument(documentOf([paragraph(words)]));
    for (let index = 0; index + 1 < chunks.length; index += 1) {
      const nextStart = chunks[index + 1]?.content.split(" ")[0] ?? "";
      expect(chunks[index]?.content.includes(nextStart)).toBe(true);
    }
  });

  it("splits a heading that is longer than a chunk", () => {
    const longHeading = { ...heading("A".repeat(2500), 1) };
    const chunks = chunkParsedDocument(documentOf([longHeading, heading("Next", 1)]));
    expect(chunks.every((chunk) => chunk.content.length <= MAX_CHUNK_CHARACTERS)).toBe(true);
  });

  it("keeps a heading whose table has no data rows", () => {
    const table: ParsedBlock = {
      ...paragraph("x"),
      kind: "table",
      text: "x",
      tableRows: [["Item", "Notes"]],
    };
    const chunks = chunkParsedDocument(documentOf([heading("Refunds", 1), table]));
    expect(chunks.map((chunk) => chunk.content)).toEqual(["Refunds"]);
  });
});
