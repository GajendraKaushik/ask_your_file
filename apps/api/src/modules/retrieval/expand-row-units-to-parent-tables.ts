import type { PassageRow } from "./search-chunks.repository.js";

export interface ScoredPassage {
  passage: PassageRow;
  score: number;
}

/**
 * A table row on its own rarely answers a question about the table, so a matched row is replaced by
 * its whole table. The table keeps the best score of the rows that pointed to it.
 */
export async function expandRowUnitsToParentTables(
  scored: ScoredPassage[],
  fetchChunks: (chunkIds: string[]) => Promise<PassageRow[]>,
): Promise<ScoredPassage[]> {
  const parentIds = [
    ...new Set(
      scored
        .filter(({ passage }) => passage.kind === "table_row" && passage.parentChunkId !== null)
        .map(({ passage }) => passage.parentChunkId as string),
    ),
  ];
  const known = new Map(scored.map(({ passage }) => [passage.chunkId, passage]));
  const missing = parentIds.filter((id) => !known.has(id));
  for (const parent of await fetchChunks(missing)) known.set(parent.chunkId, parent);

  const best = new Map<string, ScoredPassage>();
  for (const { passage, score } of scored) {
    const target =
      passage.kind === "table_row" && passage.parentChunkId
        ? known.get(passage.parentChunkId)
        : undefined;
    const resolved = target ?? passage;
    const current = best.get(resolved.chunkId);
    if (!current || score > current.score) best.set(resolved.chunkId, { passage: resolved, score });
  }
  return [...best.values()].sort((a, b) => b.score - a.score);
}
