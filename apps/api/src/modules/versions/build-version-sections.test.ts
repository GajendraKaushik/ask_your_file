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
      { headingPath: "Refunds", text: "First part.\nSecond part.", embedding: [0.5, 0.5] },
      { headingPath: "Shipping", text: "Costs apply.", embedding: [1, 1] },
    ]);
  });

  it("returns no sections for a version without chunks", () => {
    expect(buildVersionSections([])).toEqual([]);
  });
});
