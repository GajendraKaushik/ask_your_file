import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const exchangeCodeForSession = vi.fn();
const verifyOtp = vi.fn();

vi.mock("../../../lib/supabase/create-server-supabase-client", () => ({
  createServerSupabaseClient: async () => ({ auth: { exchangeCodeForSession, verifyOtp } }),
}));

const { GET } = await import("./route");

function confirmEmailLink(query: string) {
  return GET(new NextRequest(`https://app.example.com/auth/confirm?${query}`));
}

describe("GET /auth/confirm", () => {
  beforeEach(() => {
    exchangeCodeForSession.mockReset().mockResolvedValue({ error: null });
    verifyOtp.mockReset().mockResolvedValue({ error: null });
  });

  it("signs in with a PKCE code and continues to the requested page", async () => {
    const response = await confirmEmailLink("code=abc&next=/chat");
    expect(exchangeCodeForSession).toHaveBeenCalledWith("abc");
    expect(response.headers.get("location")).toBe("https://app.example.com/chat");
  });

  it("sends password-recovery links to the reset page by default", async () => {
    const response = await confirmEmailLink("token_hash=t1&type=recovery");
    expect(verifyOtp).toHaveBeenCalledWith({ type: "recovery", token_hash: "t1" });
    expect(response.headers.get("location")).toBe("https://app.example.com/reset-password");
  });

  it("sends an expired or invalid link back to login with an explanation", async () => {
    verifyOtp.mockResolvedValue({ error: { code: "otp_expired" } });
    const response = await confirmEmailLink("token_hash=t1&type=signup");
    expect(response.headers.get("location")).toBe(
      "https://app.example.com/login?error=link_invalid",
    );
  });

  it("treats a link without a code or token as invalid", async () => {
    const response = await confirmEmailLink("type=signup");
    expect(response.headers.get("location")).toContain("/login?error=link_invalid");
  });

  it("never redirects off-site, whatever `next` says", async () => {
    const response = await confirmEmailLink("code=abc&next=//evil.example.com");
    expect(response.headers.get("location")).toBe("https://app.example.com/chat");
  });
});
