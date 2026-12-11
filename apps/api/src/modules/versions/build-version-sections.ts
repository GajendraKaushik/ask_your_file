/** One row of a version's chunks, as read back from the database. */
export interface ChunkRow {
  heading_path: string;
  content: string;
  embedding: string;
}

/** A heading path's text and its average embedding: what section alignment compares. */
export interface VersionSection {
  headingPath: string;
  text: string;
  embedding: number[];
}

/** Chunks sharing a heading path form one section; the database returns each embedding as "[n,n,...]". */
export function buildVersionSections(chunks: ChunkRow[]): VersionSection[] {
  const groups = new Map<string, ChunkRow[]>();
  for (const chunk of chunks) {
    groups.set(chunk.heading_path, [...(groups.get(chunk.heading_path) ?? []), chunk]);
  }
  return [...groups].map(([headingPath, members]) => ({
    headingPath,
    text: members.map((member) => member.content).join("\n"),
    embedding: averageVectors(members.map((member) => parseEmbedding(member.embedding))),
  }));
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
