import { describe, expect, it } from "vitest";
import { decodeTextBytes } from "./decode-text-bytes.js";

describe("decodeTextBytes", () => {
  it("strips a UTF-8 byte-order mark", () => {
    expect(decodeTextBytes(Buffer.from([0xef, 0xbb, 0xbf, 0x68, 0x69]))).toBe("hi");
  });

  it("falls back to Windows-1252 after a UTF-8 byte-order mark when the rest is not UTF-8", () => {
    expect(decodeTextBytes(Buffer.from([0xef, 0xbb, 0xbf, 0x63, 0x61, 0x66, 0xe9]))).toBe("café");
  });

  it("decodes UTF-16 little- and big-endian text by its byte-order mark", () => {
    expect(decodeTextBytes(Buffer.from([0xff, 0xfe, 0x68, 0x00, 0x69, 0x00]))).toBe("hi");
    expect(decodeTextBytes(Buffer.from([0xfe, 0xff, 0x00, 0x68, 0x00, 0x69]))).toBe("hi");
  });

  it("drops a trailing odd byte in UTF-16 text instead of failing", () => {
    expect(decodeTextBytes(Buffer.from([0xff, 0xfe, 0x68, 0x00, 0x69]))).toBe("h");
    expect(decodeTextBytes(Buffer.from([0xfe, 0xff, 0x00, 0x68, 0x00]))).toBe("h");
  });

  it("reads valid UTF-8 as UTF-8", () => {
    expect(decodeTextBytes(Buffer.from("café", "utf8"))).toBe("café");
  });

  it("reads invalid UTF-8 as Windows-1252", () => {
    expect(decodeTextBytes(Buffer.from([0x63, 0x61, 0x66, 0xe9]))).toBe("café");
    expect(decodeTextBytes(Buffer.from([0x80]))).toBe("€");
  });
});
