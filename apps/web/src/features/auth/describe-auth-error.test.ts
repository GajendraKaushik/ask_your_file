import { describe, expect, it } from "vitest";
import { describeAuthError } from "./describe-auth-error";
import { findNewPasswordProblem } from "./password-policy";

describe("describeAuthError", () => {
  it("gives one generic message for a wrong email or password", () => {
    expect(describeAuthError({ code: "invalid_credentials", status: 400 })).toBe(
      "Email or password is incorrect.",
    );
  });

  it("tells unconfirmed users to check their inbox", () => {
    expect(describeAuthError({ code: "email_not_confirmed" })).toMatch(/Confirm your email/);
  });

  it("explains a network failure", () => {
    expect(describeAuthError({ status: 0 })).toMatch(/Can't reach the server/);
  });

  it("falls back to a generic message for unknown codes", () => {
    expect(describeAuthError({ code: "something_new", status: 500 })).toBe(
      "Something went wrong. Please try again.",
    );
  });
});

describe("findNewPasswordProblem", () => {
  it("rejects a short password", () => {
    expect(findNewPasswordProblem("short")).toMatch(/at least 8/);
  });

  it("accepts a long enough password", () => {
    expect(findNewPasswordProblem("long-enough-password")).toBeNull();
  });
});
