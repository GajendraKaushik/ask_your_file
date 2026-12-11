import { describe, expect, it } from "vitest";
import type { ParsedBlock } from "../../parsed-document.js";
import { stripInvisibleCharacters, stripInvisibleText } from "./strip-invisible-characters.js";

function paragraph(text: string, spans: ParsedBlock["spans"] = []): ParsedBlock {
  return {
    kind: "paragraph",
    text,
    pageStart: 1,
    pageEnd: 1,
    headingLevel: null,
    tableRows: null,
    spans,
  };
}

function span(charStart: number, charEnd: number) {
  return { pageNumber: 1, x: 0, y: 0, width: 0, height: 0, charStart, charEnd };
}

describe("stripInvisibleText", () => {
  it("removes zero-width spaces, the word joiner and the byte-order mark", () => {
    expect(stripInvisibleText("re\u200Bfund\u2060\uFEFF")).toEqual({
      text: "refund",
      removedCount: 3,
    });
  });

  it("removes characters from the Unicode tag block, which are two code units each", () => {
    expect(stripInvisibleText("hi\u{E0041}\u{E0042}there")).toEqual({
      text: "hithere",
      removedCount: 2,
    });
  });

  it("keeps zero-width joiners and non-joiners, which Persian and emoji text need", () => {
    expect(stripInvisibleText("می\u200Cخواهم").text).toBe("می\u200Cخواهم");
    expect(stripInvisibleText("👨\u200D👩\u200D👧").text).toBe("👨\u200D👩\u200D👧");
  });
});

describe("stripInvisibleCharacters", () => {
  it("moves source spans so they still cover the same characters", () => {
    const result = stripInvisibleCharacters(paragraph("ab\u200Bcd", [span(3, 5)]));
    expect(result.block.text).toBe("abcd");
    expect(result.block.spans).toEqual([expect.objectContaining({ charStart: 2, charEnd: 4 })]);
  });

  it("cleans table cells, which the chunker reads instead of the block text", () => {
    const table: ParsedBlock = {
      ...paragraph("Refund\u200B | ok\u200Dx"),
      kind: "table",
      tableRows: [["Refund\u200B", "ok\u200Dx"]],
    };
    const result = stripInvisibleCharacters(table);
    expect(result.block.tableRows).toEqual([["Refund", "ok\u200Dx"]]);
    expect(result.removedCount).toBe(2);
  });

  it("returns the block unchanged when there is nothing to remove", () => {
    const block = paragraph("plain", [span(0, 5)]);
    expect(stripInvisibleCharacters(block)).toEqual({ block, removedCount: 0 });
  });
});
