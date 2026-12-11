import { describe, expect, it } from "vitest";
import { parsePlainText } from "./parse-plain-text.js";

describe("parsePlainText", () => {
  it("splits plain text into paragraphs at blank lines, with CRLF endings", () => {
    const parsed = parsePlainText(Buffer.from("First line\r\ncontinues.\r\n\r\nSecond."), "text");
    expect(parsed.blocks.map((block) => block.text)).toEqual(["First line\ncontinues.", "Second."]);
    expect(parsed.blocks.every((block) => block.kind === "paragraph")).toBe(true);
  });

  it("turns Markdown ATX headings into heading blocks", () => {
    const parsed = parsePlainText(Buffer.from("# Title\n\n### Section\n\nBody text."), "markdown");
    expect(parsed.blocks.map((block) => [block.kind, block.headingLevel, block.text])).toEqual([
      ["heading", 1, "Title"],
      ["heading", 3, "Section"],
      ["paragraph", null, "Body text."],
    ]);
  });

  it("takes a heading on the first line even when its body follows without a blank line", () => {
    const parsed = parsePlainText(
      Buffer.from("# Refund Policy\nRefunds take 14 days."),
      "markdown",
    );
    expect(parsed.blocks.map((block) => [block.kind, block.text])).toEqual([
      ["heading", "Refund Policy"],
      ["paragraph", "Refunds take 14 days."],
    ]);
  });

  it("keeps raw HTML in Markdown as text", () => {
    const parsed = parsePlainText(Buffer.from("<img src=x onerror=alert(1)>"), "markdown");
    expect(parsed.blocks).toEqual([
      expect.objectContaining({ kind: "paragraph", text: "<img src=x onerror=alert(1)>" }),
    ]);
  });

  it("returns no blocks for an empty file", () => {
    expect(parsePlainText(Buffer.from("  \n\n "), "text").blocks).toEqual([]);
  });
});
