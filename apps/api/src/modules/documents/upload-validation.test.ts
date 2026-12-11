import { MAX_UPLOAD_BYTES } from "@cwyd/shared";
import { describe, expect, it } from "vitest";
import { validateUploadedFile } from "./upload-validation.js";

const PDF_BYTES = Buffer.from("%PDF-1.7\n1 0 obj\n<< /Type /Catalog >>\nendobj\n%%EOF\n");
const WINDOWS_EXECUTABLE_BYTES = Buffer.concat([
  Buffer.from("MZ"),
  Buffer.alloc(58),
  Buffer.from([0x80, 0, 0, 0]),
  Buffer.alloc(64),
  Buffer.from("PE\0\0"),
  Buffer.alloc(256),
]);

describe("validateUploadedFile", () => {
  it("accepts a real PDF", async () => {
    expect(await validateUploadedFile(PDF_BYTES, "policy.pdf")).toEqual({
      mimeType: "application/pdf",
      fileExtension: "pdf",
    });
  });

  it("rejects an executable renamed to .pdf", async () => {
    await expect(
      validateUploadedFile(WINDOWS_EXECUTABLE_BYTES, "report.pdf"),
    ).rejects.toMatchObject({
      code: "UNSUPPORTED_FILE_TYPE",
    });
  });

  it("rejects an empty file", async () => {
    await expect(validateUploadedFile(Buffer.alloc(0), "empty.txt")).rejects.toMatchObject({
      code: "EMPTY_FILE",
    });
  });

  it("rejects a file over the size limit", async () => {
    const oversized = Buffer.alloc(MAX_UPLOAD_BYTES + 1, "a");
    await expect(validateUploadedFile(oversized, "big.txt")).rejects.toMatchObject({
      code: "FILE_TOO_LARGE",
    });
  });

  it("accepts plain text and markdown by extension", async () => {
    const text = Buffer.from("Refunds are allowed within 30 days.\n");
    expect((await validateUploadedFile(text, "notes.txt")).mimeType).toBe("text/plain");
    expect((await validateUploadedFile(text, "README.MD")).mimeType).toBe("text/markdown");
  });

  it("accepts Windows-1252 text, leaving decoding to the parser", async () => {
    const latin1 = Buffer.from([0x43, 0x61, 0x66, 0xe9, 0x0a]);
    expect((await validateUploadedFile(latin1, "menu.txt")).mimeType).toBe("text/plain");
  });

  it("accepts text that happens to start like a bitmap signature", async () => {
    const text = Buffer.from("BMW service notes: next inspection in March.\n");
    expect((await validateUploadedFile(text, "car.txt")).mimeType).toBe("text/plain");
  });

  it("accepts UTF-16 text marked with a byte-order mark", async () => {
    const utf16 = Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from("Notes", "utf16le")]);
    expect((await validateUploadedFile(utf16, "notes.txt")).mimeType).toBe("text/plain");
  });

  it("rejects an executable renamed to .txt", async () => {
    await expect(validateUploadedFile(WINDOWS_EXECUTABLE_BYTES, "notes.txt")).rejects.toMatchObject(
      {
        code: "UNSUPPORTED_FILE_TYPE",
      },
    );
  });

  it("rejects binary bytes named .txt", async () => {
    const binary = Buffer.from([0x00, 0x01, 0x02, 0x03, 0xff, 0x00, 0x10]);
    await expect(validateUploadedFile(binary, "notes.txt")).rejects.toMatchObject({
      code: "UNSUPPORTED_FILE_TYPE",
    });
  });

  it("rejects text that claims an unsupported extension", async () => {
    await expect(validateUploadedFile(Buffer.from("hello"), "sheet.csv")).rejects.toMatchObject({
      code: "UNSUPPORTED_FILE_TYPE",
    });
  });
});
