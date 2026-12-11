import type { SupabaseClient } from "@supabase/supabase-js";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AppError } from "../../core/errors/app-error.js";
import * as repository from "./documents.repository.js";
import { uploadDocument } from "./documents.service.js";
import * as usage from "../usage/usage.repository.js";

vi.mock("./documents.repository.js");
vi.mock("../usage/usage.repository.js");

const db = {} as SupabaseClient;
const PDF_BYTES = Buffer.from("%PDF-1.7\n%%EOF\n");
const REGISTRATION = {
  documentId: "6f1c2d3e-4b5a-4c7d-8e9f-0a1b2c3d4e5f",
  versionId: "7a1c2d3e-4b5a-4c7d-8e9f-0a1b2c3d4e5f",
  versionNumber: 1,
  storagePath: "user/doc/v1.pdf",
};

describe("uploadDocument", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(usage.consumeUserQuota).mockResolvedValue();
    vi.mocked(repository.registerDocumentUpload).mockResolvedValue(REGISTRATION);
    vi.mocked(repository.storeDocumentFile).mockResolvedValue();
    vi.mocked(repository.markDocumentUploadComplete).mockResolvedValue(true);
    vi.mocked(repository.removeDocumentFile).mockResolvedValue();
    vi.mocked(repository.cancelDocumentUpload).mockResolvedValue();
  });

  it("registers, stores, then releases the upload and reports it as queued", async () => {
    const result = await uploadDocument(db, {
      fileBuffer: PDF_BYTES,
      fileName: "policy.pdf",
      title: "Leave policy.pdf",
      replaceDocumentId: undefined,
    });

    expect(result).toMatchObject({ documentId: REGISTRATION.documentId, status: "queued" });
    expect(repository.registerDocumentUpload).toHaveBeenCalledWith(
      db,
      expect.objectContaining({ title: "Leave policy.pdf", mimeType: "application/pdf" }),
    );
    expect(repository.markDocumentUploadComplete).toHaveBeenCalledWith(db, REGISTRATION.versionId);
  });

  it("reports an upload overtaken by a newer one as cancelled and removes its file", async () => {
    vi.mocked(repository.markDocumentUploadComplete).mockResolvedValue(false);
    const result = await uploadDocument(db, {
      fileBuffer: PDF_BYTES,
      fileName: "policy.pdf",
      title: undefined,
      replaceDocumentId: REGISTRATION.documentId,
    });
    expect(result.status).toBe("cancelled");
    expect(repository.removeDocumentFile).toHaveBeenCalledWith(db, REGISTRATION.storagePath);
  });

  it("rolls the registration back when the file can't be stored", async () => {
    vi.mocked(repository.storeDocumentFile).mockRejectedValue(new AppError("INTERNAL_ERROR"));

    await expect(
      uploadDocument(db, {
        fileBuffer: PDF_BYTES,
        fileName: "policy.pdf",
        title: undefined,
        replaceDocumentId: undefined,
      }),
    ).rejects.toMatchObject({ code: "INTERNAL_ERROR" });
    expect(repository.cancelDocumentUpload).toHaveBeenCalledWith(db, REGISTRATION.versionId);
    expect(repository.markDocumentUploadComplete).not.toHaveBeenCalled();
  });

  it("shortens a very long title instead of rejecting the upload", async () => {
    await uploadDocument(db, {
      fileBuffer: PDF_BYTES,
      fileName: "long.pdf",
      title: "😀".repeat(300),
      replaceDocumentId: undefined,
    });
    const [, registeredUpload] =
      vi.mocked(repository.registerDocumentUpload).mock.calls.at(-1) ?? [];
    expect(Array.from(registeredUpload?.title ?? "")).toHaveLength(255);
  });

  it("keeps both causes when the file write and its rollback both fail", async () => {
    const storageError = new AppError("INTERNAL_ERROR", { internalDetail: "storage timeout" });
    const rollbackError = new AppError("INTERNAL_ERROR", { internalDetail: "rpc down" });
    vi.mocked(repository.storeDocumentFile).mockRejectedValue(storageError);
    vi.mocked(repository.cancelDocumentUpload).mockRejectedValue(rollbackError);

    const failure = await uploadDocument(db, {
      fileBuffer: PDF_BYTES,
      fileName: "policy.pdf",
      title: undefined,
      replaceDocumentId: undefined,
    }).catch((error: unknown) => error);

    expect(failure).toBeInstanceOf(AppError);
    expect((failure as AppError).cause).toBeInstanceOf(AggregateError);
    expect(((failure as AppError).cause as AggregateError).errors).toEqual([
      storageError,
      rollbackError,
    ]);
  });

  it("never registers a file that fails validation", async () => {
    await expect(
      uploadDocument(db, {
        fileBuffer: Buffer.alloc(0),
        fileName: "empty.pdf",
        title: undefined,
        replaceDocumentId: undefined,
      }),
    ).rejects.toMatchObject({ code: "EMPTY_FILE" });
    expect(repository.registerDocumentUpload).not.toHaveBeenCalled();
  });

  it("refuses the upload before registering it when today's upload limit is reached", async () => {
    vi.mocked(usage.consumeUserQuota).mockRejectedValue(new AppError("QUOTA_EXCEEDED"));
    await expect(
      uploadDocument(db, {
        fileBuffer: PDF_BYTES,
        fileName: "a.pdf",
        title: undefined,
        replaceDocumentId: undefined,
      }),
    ).rejects.toMatchObject({ code: "QUOTA_EXCEEDED" });
    expect(repository.registerDocumentUpload).not.toHaveBeenCalled();
  });
});
