import type { VersionChangeSummary } from "@cwyd/shared";
import type { SupabaseClient } from "@supabase/supabase-js";
import { AppError } from "../../core/errors/app-error.js";
import {
  findDocumentRow,
  type DocumentRow,
  type VersionRow,
} from "../documents/documents.repository.js";
import { buildVersionSections } from "./build-version-sections.js";
import { summariseVersionChanges } from "./summarise-version-changes.js";
import {
  keepDocumentsSeparate,
  listVersionChunks,
  replacePreviousDocument,
} from "./versions.repository.js";

/**
 * What changed between two versions. Compared with the earlier document when one is named, otherwise with
 * the version before this one. Null when there is nothing earlier to compare with.
 */
export async function getVersionChanges(
  db: SupabaseClient,
  documentId: string,
  previousDocumentId: string | undefined,
): Promise<VersionChangeSummary | null> {
  const current = await requireDocumentRow(db, documentId);
  const currentVersion = activeOrLatestVersion(current);
  const previousVersion = await findPreviousVersion(
    db,
    current,
    currentVersion,
    previousDocumentId,
  );
  if (!currentVersion || !previousVersion || previousVersion.id === currentVersion.id) return null;
  const [before, after] = await Promise.all([
    listVersionChunks(db, previousVersion.id),
    listVersionChunks(db, currentVersion.id),
  ]);
  return {
    previousVersionNumber: previousVersion.version_number,
    ...summariseVersionChanges(buildVersionSections(before), buildVersionSections(after)),
  };
}

export async function keepSeparate(
  db: SupabaseClient,
  documentId: string,
  previousDocumentId: string,
): Promise<void> {
  await keepDocumentsSeparate(db, documentId, previousDocumentId);
}

export async function replaceWithNewVersion(
  db: SupabaseClient,
  documentId: string,
  previousDocumentId: string,
): Promise<void> {
  await replacePreviousDocument(db, documentId, previousDocumentId);
}

async function requireDocumentRow(db: SupabaseClient, documentId: string): Promise<DocumentRow> {
  const row = await findDocumentRow(db, documentId);
  if (!row) throw new AppError("DOCUMENT_NOT_FOUND");
  return row;
}

function activeOrLatestVersion(row: DocumentRow): VersionRow | undefined {
  return row.document_versions.find((version) => version.is_active) ?? latestVersion(row);
}

function latestVersion(row: DocumentRow): VersionRow | undefined {
  return [...row.document_versions].sort(
    (first, second) => second.version_number - first.version_number,
  )[0];
}

async function findPreviousVersion(
  db: SupabaseClient,
  current: DocumentRow,
  currentVersion: VersionRow | undefined,
  previousDocumentId: string | undefined,
): Promise<VersionRow | undefined> {
  if (previousDocumentId && previousDocumentId !== current.id) {
    return latestVersion(await requireDocumentRow(db, previousDocumentId));
  }
  if (!currentVersion) return undefined;
  return current.document_versions.find(
    (version) => version.version_number === currentVersion.version_number - 1,
  );
}
