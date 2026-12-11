import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it, vi } from "vitest";
import { consumeUserQuota, getUserQuota } from "./usage.repository.js";

function fakeDb(rpc: ReturnType<typeof vi.fn>): SupabaseClient {
  return { rpc } as unknown as SupabaseClient;
}

describe("consumeUserQuota", () => {
  it("counts a question through the consume_user_quota function", async () => {
    const rpc = vi.fn(async () => ({ data: null, error: null }));
    await consumeUserQuota(fakeDb(rpc), "question");
    expect(rpc).toHaveBeenCalledWith("consume_user_quota", { p_kind: "question" });
  });

  it("raises QUOTA_EXCEEDED when the database refuses the count", async () => {
    const rpc = vi.fn(async () => ({
      data: null,
      error: { code: "P0001", message: "QUOTA_EXCEEDED", details: null, hint: null },
    }));
    await expect(consumeUserQuota(fakeDb(rpc), "upload")).rejects.toMatchObject({
      code: "QUOTA_EXCEEDED",
      httpStatus: 429,
    });
  });
});

describe("getUserQuota", () => {
  it("maps the database row to the shared camelCase shape", async () => {
    const rpc = vi.fn(async () => ({
      data: [
        {
          questions_used: 3,
          questions_limit: 50,
          uploads_used: 1,
          uploads_limit: 10,
          resets_at: "2026-12-12T00:00:00+00:00",
        },
      ],
      error: null,
    }));
    await expect(getUserQuota(fakeDb(rpc))).resolves.toEqual({
      questionsUsed: 3,
      questionsLimit: 50,
      uploadsUsed: 1,
      uploadsLimit: 10,
      resetsAt: "2026-12-12T00:00:00.000Z",
    });
  });
});
