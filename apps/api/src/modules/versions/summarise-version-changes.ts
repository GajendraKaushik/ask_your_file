import type { VersionSection } from "./build-version-sections.js";

/**
 * Two sections this alike under a new heading are treated as the same section, renamed. Calibrated on
 * eval/section-pairs.json: renamed sections score 0.95 and above, and unrelated sections or sections that
 * differ only by a figure score 0.88 and below.
 */
const RENAMED_SECTION_SIMILARITY = 0.9;

interface SectionChanges {
  addedSections: string[];
  removedSections: string[];
  changedSections: string[];
}

/**
 * Matches sections by heading path and occurrence first. Sections that vanished and appeared are then paired by
 * embedding similarity, so a renamed section counts as changed rather than as one removed and one added.
 */
export function summariseVersionChanges(
  previous: VersionSection[],
  current: VersionSection[],
): SectionChanges {
  const previousByKey = new Map(previous.map((section) => [sectionKey(section), section]));
  const currentByKey = new Map(current.map((section) => [sectionKey(section), section]));
  const changedSections = current
    .filter((section) => {
      const before = previousByKey.get(sectionKey(section));
      return before !== undefined && normaliseText(before.text) !== normaliseText(section.text);
    })
    .map((section) => section.headingPath);
  const onlyPrevious = previous.filter((section) => !currentByKey.has(sectionKey(section)));
  const onlyCurrent = current.filter((section) => !previousByKey.has(sectionKey(section)));
  const renamed = pairRenamedSections(onlyPrevious, onlyCurrent);
  return {
    addedSections: onlyCurrent
      .filter((section) => !renamed.currentKeys.has(sectionKey(section)))
      .map((section) => section.headingPath),
    removedSections: onlyPrevious
      .filter((section) => !renamed.previousKeys.has(sectionKey(section)))
      .map((section) => section.headingPath),
    changedSections: [...changedSections, ...renamed.pairs.map((pair) => pair.headingPath)],
  };
}

function sectionKey(section: VersionSection): string {
  return `${section.headingPath}\u0000${section.occurrence}`;
}

function pairRenamedSections(
  removed: VersionSection[],
  added: VersionSection[],
): { pairs: VersionSection[]; previousKeys: Set<string>; currentKeys: Set<string> } {
  const pairs: VersionSection[] = [];
  const previousKeys = new Set<string>();
  const currentKeys = new Set<string>();
  for (const next of added) {
    const match = bestMatch(next, removed, previousKeys);
    if (!match) continue;
    previousKeys.add(sectionKey(match));
    currentKeys.add(sectionKey(next));
    pairs.push(next);
  }
  return { pairs, previousKeys, currentKeys };
}

function bestMatch(
  target: VersionSection,
  candidates: VersionSection[],
  alreadyPaired: Set<string>,
): VersionSection | null {
  let best: { section: VersionSection; similarity: number } | null = null;
  for (const candidate of candidates) {
    if (alreadyPaired.has(sectionKey(candidate))) continue;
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
