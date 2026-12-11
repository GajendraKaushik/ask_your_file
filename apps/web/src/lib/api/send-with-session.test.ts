import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiUnreachableError, SessionExpiredError } from "./api-error";
import { sendWithSession } from "./send-with-session";

const auth = vi.hoisted(() => ({ getSession: vi.fn(), refreshSession: vi.fn() }));

vi.mock("../supabase/get-browser-supabase-client", () => ({
  getBrowserSupabaseClient: () => ({ auth }),
}));

function sessionWith(token: string) {
  return { data: { session: { access_token: token } } };
}

describe("sendWithSession", () => {
  beforeEach(() => {
    auth.getSession.mockResolvedValue(sessionWith("old-token"));
    auth.refreshSession.mockResolvedValue(sessionWith("new-token"));
  });

  it("sends once with the current token when the answer is not 401", async () => {
    const attempt = vi.fn().mockResolvedValue({ status: 200 });
    await expect(sendWithSession(attempt)).resolves.toEqual({ status: 200 });
    expect(attempt).toHaveBeenCalledTimes(1);
    expect(attempt).toHaveBeenCalledWith("old-token");
    expect(auth.refreshSession).not.toHaveBeenCalled();
  });

  it("refreshes once and retries with the new token after a 401", async () => {
    const attempt = vi
      .fn()
      .mockResolvedValueOnce({ status: 401 })
      .mockResolvedValueOnce({ status: 200 });
    await expect(sendWithSession(attempt)).resolves.toEqual({ status: 200 });
    expect(attempt).toHaveBeenLastCalledWith("new-token");
  });

  it("ends the session when the retry is also rejected", async () => {
    const attempt = vi.fn().mockResolvedValue({ status: 401 });
    await expect(sendWithSession(attempt)).rejects.toBeInstanceOf(SessionExpiredError);
    expect(attempt).toHaveBeenCalledTimes(2);
  });

  it("ends the session when there is no session to start with", async () => {
    auth.getSession.mockResolvedValue({ data: { session: null } });
    await expect(sendWithSession(vi.fn())).rejects.toBeInstanceOf(SessionExpiredError);
  });

  it("ends the session when the refresh returns no session", async () => {
    auth.refreshSession.mockResolvedValue({ data: { session: null } });
    const attempt = vi.fn().mockResolvedValue({ status: 401 });
    await expect(sendWithSession(attempt)).rejects.toBeInstanceOf(SessionExpiredError);
    expect(attempt).toHaveBeenCalledTimes(1);
  });

  it("reports an unreachable server when the refresh itself throws", async () => {
    auth.refreshSession.mockRejectedValue(new TypeError("fetch failed"));
    const attempt = vi.fn().mockResolvedValue({ status: 401 });
    await expect(sendWithSession(attempt)).rejects.toBeInstanceOf(ApiUnreachableError);
  });
});
