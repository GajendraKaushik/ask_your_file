/** Scales a vector to unit length, so a dot product between two vectors is their cosine similarity. */
export function normalizeVector(vector: number[]): number[] {
  const length = Math.hypot(...vector);
  if (length === 0) return vector;
  return vector.map((value) => value / length);
}
