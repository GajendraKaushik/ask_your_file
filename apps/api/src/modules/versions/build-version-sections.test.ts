import { describe, expect, it } from "vitest";
import { buildVersionSections } from "./build-version-sections.js";

describe("buildVersionSections", () => {
  it("joins chunks that share a heading path and averages their embeddings", () => {
    const sections = buildVersionSections([
      { heading_path: "Refunds", content: "First part.", embedding: "[1,0]" },
      { heading_path: "Refunds", content: "Second part.", embedding: "[0,1]" },
      { heading_path: "Shipping", content: "Costs apply.", embedding: "[1,1]" },
    ]);
    expect(sections).toEqual([
      {
        headingPath: "Refunds",
        occurrence: 0,
        text: "First part.\nSecond part.",
        embedding: [0.5, 0.5],
      },
      { headingPath: "Shipping", occurrence: 0, text: "Costs apply.", embedding: [1, 1] },
    ]);
  });

  it("keeps repeated heading paths as separate sections, numbered in order", () => {
    const sections = buildVersionSections([
      { heading_path: "Fees", content: "Late fee.", embedding: "[1,0]" },
      { heading_path: "Terms", content: "Governed by law.", embedding: "[0,1]" },
      { heading_path: "Fees", content: "Setup fee.", embedding: "[1,0]" },
    ]);
    expect(sections.map((section) => [section.headingPath, section.occurrence])).toEqual([
      ["Fees", 0],
      ["Terms", 0],
      ["Fees", 1],
    ]);
  });

  it("returns no sections for a version without chunks", () => {
    expect(buildVersionSections([])).toEqual([]);
  });
});
