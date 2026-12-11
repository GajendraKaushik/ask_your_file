import { describe, expect, it, vi } from "vitest";
import { embedQuery } from "./embed-query.js";
import { QUERY_INSTRUCTION } from "./retrieval-settings.js";

describe("embedQuery", () => {
  it("embeds the question behind the retrieval instruction", async () => {
    const embedder = vi.fn(async () => [[0.1, 0.2]]);
    await expect(embedQuery(embedder, "refund window")).resolves.toEqual([0.1, 0.2]);
    expect(embedder).toHaveBeenCalledWith([`${QUERY_INSTRUCTION}refund window`]);
  });
});

describe("embedQuery without a vector", () => {
  it("fails as an internal error", async () => {
    await expect(embedQuery(async () => [], "q")).rejects.toMatchObject({ code: "INTERNAL_ERROR" });
  });
});
