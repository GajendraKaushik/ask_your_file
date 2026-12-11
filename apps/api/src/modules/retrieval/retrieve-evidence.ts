import type { PassageReranker } from "../../core/models/reranking-model.js";
import type { SourceSpan } from "../ingestion/parsed-document.js";
import { AppError } from "../../core/errors/app-error.js";
import { assessEvidenceStrength, type EvidenceStrength } from "./assess-evidence-strength.js";
import {
  expandRowUnitsToParentTables,
  type ScoredPassage,
} from "./expand-row-units-to-parent-tables.js";
import { fuseRankingsWithRrf } from "./fuse-rankings-with-rrf.js";
import {
  CANDIDATES_PER_SEARCH,
  FINAL_PASSAGE_COUNT,
  RERANK_POOL_SIZE,
} from "./retrieval-settings.js";
import { isSearchableQuery } from "./searchable-query.js";
import type { PassageRow, SearchedPassage } from "./search-chunks.repository.js";

export interface RetrievedPassage {
  chunkId: string;
  documentId: string;
  versionId: string;
  kind: string;
  content: string;
  headingPath: string;
  pageStart: number;
  pageEnd: number;
  spans: SourceSpan[];
  score: number;
}

export interface EvidenceResult {
  strength: EvidenceStrength;
  passages: RetrievedPassage[];
  candidateCount: number;
}

export interface EvidenceRetrieverDependencies {
  hasReadyDocuments: () => Promise<boolean>;
  embedQuery: (question: string) => Promise<number[]>;
  searchChunks: (args: {
    queryVector: number[];
    queryText: string;
    limit: number;
    documentIds: string[] | null;
  }) => Promise<SearchedPassage[]>;
  fetchChunks: (chunkIds: string[]) => Promise<PassageRow[]>;
  rerank: PassageReranker;
}

interface RetrieveEvidenceOptions {
  documentIds?: string[] | null;
}

function toRetrievedPassage(scored: ScoredPassage): RetrievedPassage {
  const { passage, score } = scored;
  return {
    chunkId: passage.chunkId,
    documentId: passage.documentId,
    versionId: passage.versionId,
    kind: passage.kind,
    content: passage.content,
    headingPath: passage.headingPath,
    pageStart: passage.pageStart,
    pageEnd: passage.pageEnd,
    spans: passage.spans,
    score,
  };
}

/** Searches, fuses, expands and reranks, and grades how well the top passages support an answer. */
export async function retrieveEvidence(
  question: string,
  deps: EvidenceRetrieverDependencies,
  options: RetrieveEvidenceOptions = {},
): Promise<EvidenceResult> {
  if (!(await deps.hasReadyDocuments())) throw new AppError("NO_READY_DOCUMENTS");
  if (!isSearchableQuery(question)) return { strength: "none", passages: [], candidateCount: 0 };

  const queryVector = await deps.embedQuery(question);
  const found = await deps.searchChunks({
    queryVector,
    queryText: question,
    limit: CANDIDATES_PER_SEARCH,
    documentIds: options.documentIds ?? null,
  });
  if (found.length === 0) return { strength: "none", passages: [], candidateCount: 0 };

  const fused = fuseRankingsWithRrf(
    found.map((p) => ({
      chunkId: p.chunkId,
      vectorRank: p.vectorRank,
      keywordRank: p.keywordRank,
    })),
  );
  const byId = new Map(found.map((p) => [p.chunkId, p]));
  const scored: ScoredPassage[] = fused.map((f) => ({
    passage: byId.get(f.chunkId) as SearchedPassage,
    score: f.score,
  }));
  const expanded = await expandRowUnitsToParentTables(scored, deps.fetchChunks);

  const pool = expanded.slice(0, RERANK_POOL_SIZE);
  const rerankScores = await deps.rerank(
    question,
    pool.map((s) => s.passage.content),
  );
  const reranked = pool
    .map((s, index) => ({
      passage: s.passage,
      score: rerankScores[index] ?? Number.NEGATIVE_INFINITY,
    }))
    .sort((a, b) => b.score - a.score)
    .slice(0, FINAL_PASSAGE_COUNT);

  return {
    strength: assessEvidenceStrength(reranked[0]?.score ?? null),
    passages: reranked.map(toRetrievedPassage),
    candidateCount: found.length,
  };
}
