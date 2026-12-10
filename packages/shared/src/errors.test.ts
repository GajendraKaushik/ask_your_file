import { describe, expect, it } from "vitest";
import { ERROR_CODES, ERROR_MESSAGES } from "./errors.js";

describe("ERROR_MESSAGES", () => {
  it("has a non-empty user-facing message for every error code", () => {
    for (const code of ERROR_CODES) {
      expect(ERROR_MESSAGES[code].trim().length).toBeGreaterThan(0);
    }
  });

  it("states the real upload size limit in the file-too-large message", () => {
    expect(ERROR_MESSAGES.FILE_TOO_LARGE).toContain("20 MB");
  });
});
