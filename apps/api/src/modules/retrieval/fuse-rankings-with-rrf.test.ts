import { describe, expect, it } from "vitest";
import { fuseRankingsWithRrf } from "./fuse-rankings-with-rrf.js";
import { RRF_CONSTANT } from "./retrieval-settings.js";

describe("fuseRankingsWithRrf", () => {
  it("ranks a candidate found by both searches above one found by a single search at the same rank", () => {
    const fused = fuseRankingsWithRrf([
      { chunkId: "only-vector", vectorRank: 1, keywordRank: null },
      { chunkId: "both", vectorRank: 2, keywordRank: 2 },
    ]);
    expect(fused.map((candidate) => candidate.chunkId)).toEqual(["both", "only-vector"]);
  });

  it("scores each list as 1 / (constant + rank)", () => {
    const [top] = fuseRankingsWithRrf([{ chunkId: "a", vectorRank: 1, keywordRank: 1 }]);
    expect(top?.score).toBeCloseTo(2 / (RRF_CONSTANT + 1));
  });

  it("keeps a candidate that only the keyword search returned", () => {
    const fused = fuseRankingsWithRrf([{ chunkId: "exact-id", vectorRank: null, keywordRank: 1 }]);
    expect(fused).toEqual([{ chunkId: "exact-id", score: 1 / (RRF_CONSTANT + 1) }]);
  });
});
