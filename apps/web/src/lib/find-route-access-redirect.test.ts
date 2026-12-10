import { describe, expect, it } from "vitest";
import { findRouteAccessRedirect } from "./find-route-access-redirect";

describe("findRouteAccessRedirect", () => {
  it("sends signed-out visitors to login and remembers where they were going", () => {
    expect(findRouteAccessRedirect("/chat", "?doc=1", false)).toBe(
      "/login?next=%2Fchat%3Fdoc%3D1",
    );
  });

  it("lets signed-out visitors reach the sign-in pages and email links", () => {
    expect(findRouteAccessRedirect("/login", "", false)).toBeNull();
    expect(findRouteAccessRedirect("/auth/confirm", "?code=x", false)).toBeNull();
  });

  it("does not treat look-alike paths as public", () => {
    expect(findRouteAccessRedirect("/login-history", "", false)).toMatch(/^\/login\?next=/);
    expect(findRouteAccessRedirect("/signupfoo", "", false)).toMatch(/^\/login\?next=/);
  });

  it("sends signed-in users away from the sign-in pages", () => {
    expect(findRouteAccessRedirect("/signup", "", true)).toBe("/chat");
  });

  it("lets signed-in users through to the app and to password reset", () => {
    expect(findRouteAccessRedirect("/chat", "", true)).toBeNull();
    expect(findRouteAccessRedirect("/reset-password", "", true)).toBeNull();
  });
});
