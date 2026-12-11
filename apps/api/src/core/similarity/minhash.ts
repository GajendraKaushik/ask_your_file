/** Long enough that the similarity estimate is within a few hundredths of the true value. */
const SIGNATURE_LENGTH = 128;
const SHINGLE_WORDS = 3;
const MAX_HASH = 0xffffffff;

/**
 * A fixed-size sketch of a text's word shingles. Two texts' sketches agree on about as many slots as
 * their shingle sets overlap (Jaccard similarity). Empty text has no sketch.
 */
export function computeMinHashSignature(text: string): number[] {
  const shingles = wordShingles(text);
  if (shingles.size === 0) return [];
  const signature = new Array<number>(SIGNATURE_LENGTH).fill(MAX_HASH);
  for (const shingle of shingles) {
    const base = hashText(shingle);
    for (let slot = 0; slot < SIGNATURE_LENGTH; slot += 1) {
      const value = permuteHash(base, slot);
      if (value < (signature[slot] ?? MAX_HASH)) signature[slot] = value;
    }
  }
  // Stored as a Postgres integer, which is signed; equality between sketches is unaffected.
  return signature.map((value) => value | 0);
}

/** The share of slots two sketches agree on; 0 when either is empty or they were made differently. */
export function estimateMinHashSimilarity(first: number[], second: number[]): number {
  if (first.length === 0 || first.length !== second.length) return 0;
  let agreeing = 0;
  for (let slot = 0; slot < first.length; slot += 1) {
    if (first[slot] === second[slot]) agreeing += 1;
  }
  return agreeing / first.length;
}

function wordShingles(text: string): Set<string> {
  const words =
    text
      .normalize("NFKC")
      .toLowerCase()
      .match(/[\p{L}\p{N}]+/gu) ?? [];
  const shingles = new Set<string>();
  for (let start = 0; start + SHINGLE_WORDS <= words.length; start += 1) {
    shingles.add(words.slice(start, start + SHINGLE_WORDS).join(" "));
  }
  if (shingles.size === 0 && words.length > 0) shingles.add(words.join(" "));
  return shingles;
}

/** FNV-1a: a stable 32-bit hash of one shingle. */
function hashText(text: string): number {
  let hash = 0x811c9dc5;
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

/** Gives each slot its own ordering of the same shingle hashes, which is what makes the slots independent. */
function permuteHash(base: number, slot: number): number {
  let value = Math.imul(base ^ Math.imul(slot + 1, 0x9e3779b1), 0x85ebca6b);
  value ^= value >>> 13;
  value = Math.imul(value, 0xc2b2ae35);
  value ^= value >>> 16;
  return value >>> 0;
}
