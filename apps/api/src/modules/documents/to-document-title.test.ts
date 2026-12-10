import { describe, expect, it } from "vitest";
import { toDocumentTitle } from "./to-document-title.js";

describe("toDocumentTitle", () => {
  it("drops folders, including path traversal attempts", () => {
    expect(toDocumentTitle("../../etc/passwd")).toBe("passwd");
    expect(toDocumentTitle("C:\\Users\\me\\Contract.pdf")).toBe("Contract.pdf");
  });

  it("removes control characters and collapses whitespace", () => {
    expect(toDocumentTitle("Quarterly\u0000 \t report\n.pdf")).toBe("Quarterly report.pdf");
  });

  it("keeps emoji and non-Latin names intact", () => {
    expect(toDocumentTitle("📄 Отчёт.pdf")).toBe("📄 Отчёт.pdf");
  });

  it("limits very long names to 255 characters without splitting an emoji", () => {
    const title = toDocumentTitle(`${"😀".repeat(300)}.pdf`);
    expect(Array.from(title)).toHaveLength(255);
    expect(title.endsWith("😀")).toBe(true);
  });

  it("falls back to a placeholder when nothing is left", () => {
    expect(toDocumentTitle("/\u0001/")).toBe("Untitled document");
  });
});
