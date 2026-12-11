import type { SupabaseClient } from "@supabase/supabase-js";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ParsedDocument } from "../parsed-document.js";
import * as indexing from "../indexing/version-indexing.repository.js";
import { ClaimLostError } from "../claim-lost-error.js";
import type { ClaimedIngestionJob } from "../queue/ingestion-queue.repository.js";
import * as fetchStage from "../stages/fetch-verified-document-file.js";
import { parseDocumentFile } from "./parse-document-file.js";
import { runIngestionPipeline } from "./run-ingestion-pipeline.js";

vi.mock("../indexing/version-indexing.repository.js");
vi.mock("../queue/ingestion-queue.repository.js");
vi.mock("../stages/fetch-verified-document-file.js");
vi.mock("./parse-document-file.js");

const db = {} as SupabaseClient;
const JOB: ClaimedIngestionJob = {
  jobId: "b1000000-0000-4000-8000-000000000001",
  versionId: "a1000000-0000-4000-8000-000000000001",
  documentId: "a0000000-0000-4000-8000-00000000000d",
  userId: "aaaaaaaa-0000-4000-8000-000000000001",
  storagePath: "aaaaaaaa-0000-4000-8000-000000000001/a/v1.pdf",
  mimeType: "application/pdf",
  byteSize: 100,
  sha256: "a".repeat(64),
  attempts: 1,
};
const CLAIM = { versionId: JOB.versionId, userId: JOB.userId, attempt: JOB.attempts };

const PARSED_WITH_TEXT: ParsedDocument = {
  pageCount: 1,
  scannedPageNumbers: [],
  hiddenTextRuns: [],
  blocks: [
    {
      kind: "paragraph",
      text: "Refunds are issued within 14 days.",
      pageStart: 1,
      pageEnd: 1,
      headingLevel: null,
      tableRows: null,
      spans: [{ pageNumber: 1, x: 0, y: 0, width: 1, height: 0.1, charStart: 0, charEnd: 34 }],
    },
  ],
};
const PARSED_WITHOUT_TEXT: ParsedDocument = { ...PARSED_WITH_TEXT, blocks: [] };

function dependencies(embedder = vi.fn(async (texts: string[]) => texts.map(() => [1, 0]))) {
  return { db, embedder };
}

describe("runIngestionPipeline", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(indexing.findVersionStatus).mockResolvedValue("processing");
    vi.mocked(fetchStage.fetchVerifiedDocumentFile).mockResolvedValue(Buffer.from("%PDF"));
    vi.mocked(parseDocumentFile).mockResolvedValue(PARSED_WITH_TEXT);
    vi.mocked(indexing.saveVersionChunks).mockResolvedValue();
    vi.mocked(indexing.activateDocumentVersion).mockResolvedValue();
    vi.mocked(indexing.discardVersionChunks).mockResolvedValue();
  });

  it("does nothing when the version is no longer processing", async () => {
    vi.mocked(indexing.findVersionStatus).mockResolvedValue("cancelled");
    await runIngestionPipeline(JOB, dependencies());
    expect(fetchStage.fetchVerifiedDocumentFile).not.toHaveBeenCalled();
    expect(indexing.activateDocumentVersion).not.toHaveBeenCalled();
  });

  it("clears earlier partial chunks, saves the new ones, then activates the version", async () => {
    await runIngestionPipeline(JOB, dependencies());
    expect(indexing.saveVersionChunks).toHaveBeenCalledWith(db, CLAIM, [
      expect.objectContaining({ chunk_index: 0, kind: "text" }),
    ]);
    expect(indexing.activateDocumentVersion).toHaveBeenCalledWith(db, CLAIM);
    const discardedAt = vi.mocked(indexing.discardVersionChunks).mock.invocationCallOrder[0] ?? 0;
    const savedAt = vi.mocked(indexing.saveVersionChunks).mock.invocationCallOrder[0] ?? 0;
    const activatedAt =
      vi.mocked(indexing.activateDocumentVersion).mock.invocationCallOrder[0] ?? 0;
    expect(discardedAt).toBeLessThan(savedAt);
    expect(savedAt).toBeLessThan(activatedAt);
  });

  it("stores the trust report of the attempt before activating the version", async () => {
    await runIngestionPipeline(JOB, dependencies());
    expect(indexing.saveVersionTrustReport).toHaveBeenCalledWith(
      db,
      CLAIM,
      expect.objectContaining({ hiddenTextCount: 0, instructionLikeCount: 0 }),
    );
    const reportedAt = vi.mocked(indexing.saveVersionTrustReport).mock.invocationCallOrder[0] ?? 0;
    const activatedAt =
      vi.mocked(indexing.activateDocumentVersion).mock.invocationCallOrder[0] ?? 0;
    expect(reportedAt).toBeLessThan(activatedAt);
  });

  it("stops quietly when the claim is taken over while saving, and does not activate", async () => {
    vi.mocked(indexing.saveVersionChunks).mockRejectedValue(new ClaimLostError());
    await expect(runIngestionPipeline(JOB, dependencies())).rejects.toBeInstanceOf(ClaimLostError);
    expect(indexing.activateDocumentVersion).not.toHaveBeenCalled();
  });

  it("discards the attempt's chunks and rethrows when a stage fails", async () => {
    const embedder = vi.fn(async () => {
      throw new Error("model crashed");
    });
    await expect(runIngestionPipeline(JOB, dependencies(embedder))).rejects.toThrow(
      "model crashed",
    );
    expect(indexing.discardVersionChunks).toHaveBeenCalledWith(db, CLAIM);
    expect(indexing.activateDocumentVersion).not.toHaveBeenCalled();
  });

  it("fails permanently with a user-facing reason for a document with no text", async () => {
    vi.mocked(parseDocumentFile).mockResolvedValue(PARSED_WITHOUT_TEXT);
    const failure = await runIngestionPipeline(JOB, dependencies()).catch(
      (error: unknown) => error,
    );
    expect(failure).toMatchObject({ code: "DOCUMENT_HAS_NO_TEXT", isPermanent: true });
    expect(indexing.discardVersionChunks).toHaveBeenCalledWith(db, CLAIM);
  });
});
