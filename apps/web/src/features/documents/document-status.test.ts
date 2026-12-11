import { describe, expect, it } from "vitest";
import type { DocumentSummary, DocumentVersion } from "@cwyd/shared";
import { describeFailure, describeVersionStatus, isStillProcessing } from "./document-status";

const VERSION_ID = "11111111-1111-4111-8111-111111111111";

function versionWith(overrides: Partial<DocumentVersion>): DocumentVersion {
  return {
    id: VERSION_ID,
    versionNumber: 1,
    status: "ready",
    failureCode: null,
    progressPercent: 100,
    mimeType: "application/pdf",
    pageCount: 3,
    trustReport: null,
    changeSummary: null,
    createdAt: "2026-12-11T10:00:00.000Z",
    ...overrides,
  };
}

function documentWith(status: DocumentVersion["status"]): DocumentSummary {
  const version = versionWith({ status });
  return {
    id: "22222222-2222-4222-8222-222222222222",
    title: "Policy",
    createdAt: "2026-12-11T10:00:00.000Z",
    activeVersion: null,
    latestVersion: version,
    likelyPreviousDocument: null,
    replacedDocument: null,
  };
}

describe("isStillProcessing", () => {
  it("is true while any document is queued or processing", () => {
    expect(isStillProcessing([documentWith("ready"), documentWith("processing")])).toBe(true);
    expect(isStillProcessing([documentWith("queued")])).toBe(true);
  });

  it("is false once every document has finished, so polling stops", () => {
    expect(isStillProcessing([documentWith("ready"), documentWith("failed")])).toBe(false);
    expect(isStillProcessing([])).toBe(false);
  });
});

describe("describeVersionStatus", () => {
  it("shows the percentage while processing", () => {
    expect(describeVersionStatus(versionWith({ status: "processing", progressPercent: 40 }))).toBe(
      "Processing 40%",
    );
  });
});

describe("describeFailure", () => {
  it("uses the shared message for a known failure code", () => {
    const version = versionWith({ status: "failed", failureCode: "PDF_PASSWORD_PROTECTED" });
    expect(describeFailure(version)).toMatch(/password/i);
  });

  it("gives a clear next step when the reason is unknown", () => {
    expect(describeFailure(versionWith({ status: "failed" }))).toMatch(/upload it again/);
  });
});
