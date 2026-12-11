import type { VersionSection } from "./build-version-sections.js";

/** Two sections whose text is this alike under a new heading are treated as the same section, renamed. */
const RENAMED_SECTION_SIMILARITY = 0.9;

interface SectionChanges {
  addedSections: string[];
  removedSections: string[];
  changedSections: string[];
}

/**
 * Matches sections by heading path first. Headings that vanished and appeared are then paired by embedding
 * similarity, so a renamed section counts as changed rather than as one removed and one added.
 */
export function summariseVersionChanges(
  previous: VersionSection[],
  current: VersionSection[],
): SectionChanges {
  const previousByPath = new Map(previous.map((section) => [section.headingPath, section]));
  const currentByPath = new Map(current.map((section) => [section.headingPath, section]));
  const changedSections = current
    .filter((section) => {
      const before = previousByPath.get(section.headingPath);
      return before !== undefined && normaliseText(before.text) !== normaliseText(section.text);
    })
    .map((section) => section.headingPath);
  const onlyPrevious = previous.filter((section) => !currentByPath.has(section.headingPath));
  const onlyCurrent = current.filter((section) => !previousByPath.has(section.headingPath));
  const renamed = pairRenamedSections(onlyPrevious, onlyCurrent);
  return {
    addedSections: onlyCurrent
      .filter((section) => !renamed.currentPaths.has(section.headingPath))
      .map((section) => section.headingPath),
    removedSections: onlyPrevious
      .filter((section) => !renamed.previousPaths.has(section.headingPath))
      .map((section) => section.headingPath),
    changedSections: [...changedSections, ...renamed.pairs.map((pair) => pair.headingPath)],
  };
}

function pairRenamedSections(
  removed: VersionSection[],
  added: VersionSection[],
): { pairs: VersionSection[]; previousPaths: Set<string>; currentPaths: Set<string> } {
  const pairs: VersionSection[] = [];
  const previousPaths = new Set<string>();
  const currentPaths = new Set<string>();
  for (const next of added) {
    const match = bestMatch(next, removed, previousPaths);
    if (!match) continue;
    previousPaths.add(match.headingPath);
    currentPaths.add(next.headingPath);
    pairs.push(next);
  }
  return { pairs, previousPaths, currentPaths };
}

function bestMatch(
  target: VersionSection,
  candidates: VersionSection[],
  alreadyPaired: Set<string>,
): VersionSection | null {
  let best: { section: VersionSection; similarity: number } | null = null;
  for (const candidate of candidates) {
    if (alreadyPaired.has(candidate.headingPath)) continue;
    const similarity = cosineSimilarity(target.embedding, candidate.embedding);
    if (similarity >= RENAMED_SECTION_SIMILARITY && (!best || similarity > best.similarity)) {
      best = { section: candidate, similarity };
    }
  }
  return best?.section ?? null;
}

function cosineSimilarity(first: number[], second: number[]): number {
  if (first.length === 0 || first.length !== second.length) return 0;
  let dot = 0;
  let firstNorm = 0;
  let secondNorm = 0;
  for (let index = 0; index < first.length; index += 1) {
    const a = first[index] ?? 0;
    const b = second[index] ?? 0;
    dot += a * b;
    firstNorm += a * a;
    secondNorm += b * b;
  }
  const denominator = Math.sqrt(firstNorm) * Math.sqrt(secondNorm);
  return denominator === 0 ? 0 : dot / denominator;
}

function normaliseText(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}
