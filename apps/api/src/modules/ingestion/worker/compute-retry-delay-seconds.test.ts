import { describe, expect, it } from "vitest";
import { computeRetryDelaySeconds, MAX_INGESTION_ATTEMPTS } from "./compute-retry-delay-seconds.js";

describe("computeRetryDelaySeconds", () => {
  it("backs off between attempts", () => {
    expect(computeRetryDelaySeconds(1)).toBe(15);
    expect(computeRetryDelaySeconds(2)).toBe(60);
  });

  it("stops retrying once every attempt is used", () => {
    expect(computeRetryDelaySeconds(MAX_INGESTION_ATTEMPTS)).toBeNull();
  });
});
