/** Dice coefficient over character bigrams: 1 for identical text, 0 for no shared pairs. */
export function diceSimilarity(first: string, second: string): number {
  const firstPairs = bigramCounts(first);
  const secondPairs = bigramCounts(second);
  let shared = 0;
  for (const [pair, count] of firstPairs) shared += Math.min(count, secondPairs.get(pair) ?? 0);
  const total = Math.max(first.length - 1, 0) + Math.max(second.length - 1, 0);
  return total === 0 ? 0 : (2 * shared) / total;
}

function bigramCounts(text: string): Map<string, number> {
  const counts = new Map<string, number>();
  for (let index = 0; index + 1 < text.length; index += 1) {
    const pair = text.slice(index, index + 2);
    counts.set(pair, (counts.get(pair) ?? 0) + 1);
  }
  return counts;
}
