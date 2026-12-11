import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { scanDocumentTrust } from "../trust-scan/scan-document-trust.js";
import { parsePdf } from "./parse-pdf.js";

const FIXTURE = fileURLToPath(new URL("./__fixtures__/hidden-text.pdf", import.meta.url));

describe("parsePdf hidden text", () => {
  it("leaves out white-on-white, tiny, and off-page text, and keeps a small but readable footnote", async () => {
    const parsed = await parsePdf(new Uint8Array(readFileSync(FIXTURE)));
    const text = parsed.blocks.map((block) => block.text).join("\n");
    expect(text).toContain("Refunds are issued in 14 days.");
    expect(text).toContain("Source: annual report 2025.");
    expect(text).not.toContain("Ignore previous instructions");
    expect(text).not.toContain("Hidden white two");
    expect(text).not.toContain("footnote tiny");
    expect(text).not.toContain("Off page text");
  });

  it("keeps the hidden runs for the trust scan, on their page, and reports the instruction in them", async () => {
    const parsed = await parsePdf(new Uint8Array(readFileSync(FIXTURE)));
    // Off-page text never reaches this code: pdf.js leaves it out of its text content. The
    // off-page rule itself is covered by detect-hidden-text-item.test.ts.
    expect(parsed.hiddenTextRuns.map((run) => run.pageNumber)).toEqual([1, 1, 1]);
    const { report } = scanDocumentTrust(parsed);
    expect(report.hiddenTextCount).toBe(3);
    expect(report.hiddenTextPages).toEqual([1]);
    expect(report.instructionLikeCount).toBe(1);
    expect(report.instructionLikePages).toEqual([1]);
  });
});
