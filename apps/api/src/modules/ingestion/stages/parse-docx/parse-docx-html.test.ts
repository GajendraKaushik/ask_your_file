import { describe, expect, it } from "vitest";
import { parseDocxHtml } from "./parse-docx-html.js";

describe("parseDocxHtml", () => {
  it("returns no blocks for an empty document", () => {
    expect(parseDocxHtml("").blocks).toEqual([]);
  });

  it("keeps a soft line break as a word boundary", () => {
    expect(parseDocxHtml("<p>Refunds are<br />issued</p>").blocks[0]?.text).toBe(
      "Refunds are issued",
    );
  });

  it("separates paragraphs inside a table cell", () => {
    const parsed = parseDocxHtml("<table><tr><td><p>One</p><p>Two</p></td></tr></table>");
    expect(parsed.blocks[0]?.tableRows).toEqual([["One Two"]]);
  });

  it("drops a table whose cells are all empty", () => {
    expect(parseDocxHtml("<table><tr><td></td><td></td></tr></table>").blocks).toEqual([]);
  });

  it("keeps nested list items as separate bullets", () => {
    const parsed = parseDocxHtml("<ul><li><p>First</p><ul><li>Sub</li></ul></li></ul>");
    expect(parsed.blocks.map((block) => block.text)).toEqual(["• First", "• Sub"]);
  });

  it("ignores images", () => {
    const parsed = parseDocxHtml('<p>x<img src="data:image/png;base64,AAA"></p>');
    expect(parsed.blocks.map((block) => block.text)).toEqual(["x"]);
  });

  it("treats text that looks like markup as plain text", () => {
    const parsed = parseDocxHtml("<p>&lt;script&gt;alert(1)&lt;/script&gt;</p>");
    expect(parsed.blocks[0]?.text).toBe("<script>alert(1)</script>");
  });
});
