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
  const linkedRows = new Map<string, VersionLinks>();
  for (const row of rows) {
    const newest = candidates.find((candidate) => candidate.documentId === row.id);
    const others = candidates.filter(
      (candidate) => candidate.documentId !== row.id && !isReplaced(candidate.documentId, rows),
    );
    const previous = newest
      ? findLikelyPreviousVersion(newest, others, new Set(row.kept_separate_from))
      : null;
    linkedRows.set(row.id, {
      likelyPreviousDocument: previous
        ? { documentId: previous.documentId, title: previous.title }
        : null,
      replacedDocument: findReplacedDocument(row, rows),
    });
  }
  return linkedRows;
}

function toCandidate(row: DocumentRow): VersionCandidate[] {
  const active = row.document_versions.find((version) => version.is_active);
  const signature = active?.minhash_signature ?? null;
  if (!signature || signature.length === 0) return [];
  return [{ documentId: row.id, title: row.title, createdAt: row.created_at, signature }];
}

function isReplaced(documentId: string, rows: DocumentRow[]): boolean {
  return rows.some((row) => row.superseded_by_document_id === documentId && row.id !== documentId);
}

function findReplacedDocument(row: DocumentRow, rows: DocumentRow[]): DocumentLink | null {
  const replaced = rows.find((other) => other.superseded_by_document_id === row.id);
  return replaced ? { documentId: replaced.id, title: replaced.title } : null;
}
