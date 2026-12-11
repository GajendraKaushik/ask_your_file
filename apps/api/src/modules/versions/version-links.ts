import type { DocumentLink } from "@cwyd/shared";
import type { DocumentRow } from "../documents/documents.repository.js";
import {
  findLikelyPreviousVersion,
  type VersionCandidate,
} from "./find-likely-previous-version.js";

interface VersionLinks {
  likelyPreviousDocument: DocumentLink | null;
  replacedDocument: DocumentLink | null;
}

/**
 * Works out, for each document, which older document it likely replaces and which one it replaced. Only
 * documents with a searchable version and a signature take part, and a document the user replaced is never
 * offered as a previous version again.
 */
export function buildVersionLinks(rows: DocumentRow[]): Map<string, VersionLinks> {
  const candidates = rows.flatMap((row) => toCandidate(row));
  const candidateByDocumentId = new Map(
    candidates.map((candidate) => [candidate.documentId, candidate]),
  );
  const replacedIds = new Set(
    rows.flatMap((row) => (row.superseded_by_document_id ? [row.superseded_by_document_id] : [])),
  );
  const offerable = candidates.filter((candidate) => !replacedIds.has(candidate.documentId));
  const replacedByDocumentId = firstReplacedDocuments(rows);
  return new Map(
    rows.map((row) => {
      const newest = candidateByDocumentId.get(row.id);
      const previous = newest
        ? findLikelyPreviousVersion(newest, offerable, new Set(row.kept_separate_from))
        : null;
      const replaced = replacedByDocumentId.get(row.id);
      return [
        row.id,
        {
          likelyPreviousDocument: previous
            ? { documentId: previous.documentId, title: previous.title }
            : null,
          replacedDocument: replaced ? { documentId: replaced.id, title: replaced.title } : null,
        },
      ];
    }),
  );
}

/** The first document each document replaced, keyed by the replacing document. */
function firstReplacedDocuments(rows: DocumentRow[]): Map<string, DocumentRow> {
  const replaced = new Map<string, DocumentRow>();
  for (const row of rows) {
    const replacingId = row.superseded_by_document_id;
    if (replacingId && !replaced.has(replacingId)) replaced.set(replacingId, row);
  }
  return replaced;
}

function toCandidate(row: DocumentRow): VersionCandidate[] {
  const active = row.document_versions.find((version) => version.is_active);
  const signature = active?.minhash_signature ?? null;
  if (!signature || signature.length === 0) return [];
  return [{ documentId: row.id, title: row.title, createdAt: row.created_at, signature }];
}
