import { describe, expect, it } from "vitest";
import { renderTableAsMarkdown } from "./render-table-as-markdown.js";

describe("renderTableAsMarkdown", () => {
  it("pads short rows and escapes pipes inside cells", () => {
    expect(renderTableAsMarkdown([["Name", "Notes"], ["A|B"]])).toBe(
      ["| Name | Notes |", "| --- | --- |", "| A\\|B |  |"].join("\n"),
    );
  });
});
