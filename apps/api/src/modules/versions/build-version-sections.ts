/** One row of a version's chunks, as read back from the database. */
export interface ChunkRow {
  heading_path: string;
  content: string;
  embedding: string;
}

/**
 * A run of chunks under one heading path, and its average embedding: what section alignment compares.
 * A heading path can appear more than once in a version, so the occurrence numbers those runs in order.
 */
export interface VersionSection {
  headingPath: string;
  occurrence: number;
  text: string;
  embedding: number[];
}

/** Consecutive chunks sharing a heading path form one section; the database returns each embedding as "[n,n,...]". */
export function buildVersionSections(chunks: ChunkRow[]): VersionSection[] {
  const occurrences = new Map<string, number>();
  return groupConsecutiveByHeading(chunks).map((run) => {
    const occurrence = occurrences.get(run.headingPath) ?? 0;
    occurrences.set(run.headingPath, occurrence + 1);
    return {
      headingPath: run.headingPath,
      occurrence,
      text: run.members.map((member) => member.content).join("\n"),
      embedding: averageVectors(run.members.map((member) => parseEmbedding(member.embedding))),
    };
  });
}

function groupConsecutiveByHeading(
  chunks: ChunkRow[],
): { headingPath: string; members: ChunkRow[] }[] {
  const runs: { headingPath: string; members: ChunkRow[] }[] = [];
  for (const chunk of chunks) {
    const lastRun = runs.at(-1);
    if (lastRun?.headingPath === chunk.heading_path) {
      lastRun.members.push(chunk);
    } else {
      runs.push({ headingPath: chunk.heading_path, members: [chunk] });
    }
  }
  return runs;
}

function parseEmbedding(stored: string): number[] {
  return JSON.parse(stored) as number[];
}

function averageVectors(vectors: number[][]): number[] {
  const first = vectors[0] ?? [];
  const sums = first.map(() => 0);
  for (const vector of vectors) {
    vector.forEach((value, index) => {
      sums[index] = (sums[index] ?? 0) + value;
    });
  }
  return sums.map((sum) => sum / vectors.length);
}
