import { describe, expect, it } from "vitest";
import { toSafeRedirectPath } from "./to-safe-redirect-path";

describe("toSafeRedirectPath", () => {
  it("keeps a same-site path", () => {
    expect(toSafeRedirectPath("/chat?doc=1", "/fallback")).toBe("/chat?doc=1");
  });

  it.each([
    "https://evil.example.com",
    "//evil.example.com",
    "/\\evil.example.com",
    "/\t/evil.example.com",
    "/\n/evil.example.com",
    "/\r\\evil.example.com",
    "chat",
    "",
  ])(
    "replaces %j with the fallback",
    (candidate) => {
      expect(toSafeRedirectPath(candidate, "/fallback")).toBe("/fallback");
    },
  );

  it("uses the fallback when there is no candidate", () => {
    expect(toSafeRedirectPath(null, "/fallback")).toBe("/fallback");
  });
});
