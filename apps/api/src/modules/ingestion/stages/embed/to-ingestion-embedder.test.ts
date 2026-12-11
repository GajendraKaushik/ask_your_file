import { describe, expect, it, vi } from "vitest";
import { ModelUnavailableError } from "../../../../core/models/model-unavailable-error.js";
import { IngestionError } from "../../ingestion-error.js";
import { toIngestionEmbedder } from "./to-ingestion-embedder.js";

describe("toIngestionEmbedder", () => {
  it("maps a model that could not load to a transient ingestion failure", async () => {
    const embedder = toIngestionEmbedder(
      vi.fn(async () => {
        throw new ModelUnavailableError(new Error("download reset"));
      }),
    );
    const failure = await embedder(["one"]).catch((error: unknown) => error);
    expect(failure).toBeInstanceOf(IngestionError);
    expect((failure as IngestionError).code).toBe("EMBEDDING_MODEL_UNAVAILABLE");
    expect((failure as IngestionError).isPermanent).toBe(false);
  });

  it("passes other errors through unchanged", async () => {
    const original = new Error("bad input");
    await expect(toIngestionEmbedder(async () => Promise.reject(original))(["x"])).rejects.toBe(
      original,
    );
  });
});
