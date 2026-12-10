import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";
import { registerDocumentUpload } from "./documents.repository.js";

function createDbReturningRpcError(error: { code: string; message: string; details?: string }) {
  return { rpc: async () => ({ data: null, error }) } as unknown as SupabaseClient;
}

const UPLOAD = {
  title: "Policy.pdf",
  sha256: "a".repeat(64),
  mimeType: "application/pdf" as const,
  byteSize: 1000,
  fileExtension: "pdf",
  replaceDocumentId: undefined,
};

describe("registerDocumentUpload error mapping", () => {
  it("turns a duplicate into DUPLICATE_DOCUMENT with the existing document id", async () => {
    const existingDocumentId = "6f1c2d3e-4b5a-4c7d-8e9f-0a1b2c3d4e5f";
    const db = createDbReturningRpcError({
      code: "P0001",
      message: "DUPLICATE_DOCUMENT",
      details: existingDocumentId,
    });
    await expect(registerDocumentUpload(db, UPLOAD)).rejects.toMatchObject({
      code: "DUPLICATE_DOCUMENT",
      httpStatus: 409,
      existingDocumentId,
    });
  });

  it("maps a business rule raised by the database to its API code", async () => {
    const db = createDbReturningRpcError({ code: "P0001", message: "DOCUMENT_LIMIT_REACHED" });
    await expect(registerDocumentUpload(db, UPLOAD)).rejects.toMatchObject({
      code: "DOCUMENT_LIMIT_REACHED",
    });
  });

  it("treats any other database error as an internal error", async () => {
    const db = createDbReturningRpcError({ code: "23514", message: "check constraint violated" });
    await expect(registerDocumentUpload(db, UPLOAD)).rejects.toMatchObject({
      code: "INTERNAL_ERROR",
      httpStatus: 500,
    });
  });

  it("does not trust an unknown message even with the business-rule code", async () => {
    const db = createDbReturningRpcError({ code: "P0001", message: "NOT_A_REAL_CODE" });
    await expect(registerDocumentUpload(db, UPLOAD)).rejects.toMatchObject({
      code: "INTERNAL_ERROR",
    });
  });
});
