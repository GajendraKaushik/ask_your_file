import { describe, expect, it } from "vitest";
import { MAX_UPLOAD_BYTES } from "@cwyd/shared";
import { findUploadProblem } from "./validate-upload-file";

describe("findUploadProblem", () => {
  it("accepts each supported extension regardless of case", () => {
    for (const name of ["report.PDF", "terms.docx", "notes.txt", "readme.md", "guide.markdown"]) {
      expect(findUploadProblem({ name, size: 100 })).toBeNull();
    }
  });

  it("rejects an empty file", () => {
    expect(findUploadProblem({ name: "a.pdf", size: 0 })).toBe("EMPTY_FILE");
  });

  it("rejects a file over the upload limit, even at exactly one byte over", () => {
    expect(findUploadProblem({ name: "a.pdf", size: MAX_UPLOAD_BYTES })).toBeNull();
    expect(findUploadProblem({ name: "a.pdf", size: MAX_UPLOAD_BYTES + 1 })).toBe("FILE_TOO_LARGE");
  });

  it("rejects an unsupported or missing extension", () => {
    expect(findUploadProblem({ name: "photo.png", size: 10 })).toBe("UNSUPPORTED_FILE_TYPE");
    expect(findUploadProblem({ name: "README", size: 10 })).toBe("UNSUPPORTED_FILE_TYPE");
  });
});
