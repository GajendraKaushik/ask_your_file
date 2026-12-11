import { describe, expect, it } from "vitest";
import { formatCitationLabel } from "./citation-label";

describe("formatCitationLabel", () => {
  it("names the document, version and page", () => {
    expect(
      formatCitationLabel({ documentTitle: "Policy", versionNumber: 2, pageNumber: 4 }, false),
    ).toBe("Policy · v2 · p. 4");
  });

  it("says the source was deleted instead of showing a stale title", () => {
    expect(
      formatCitationLabel({ documentTitle: "Policy", versionNumber: 2, pageNumber: 4 }, true),
    ).toBe("Source deleted");
  });
});
