import { readFile } from "node:fs/promises";
import { basename, join } from "node:path";
import type { EvalEnvironment } from "./eval-environment.js";

const POLL_INTERVAL_MS = 3000;
const POLL_TIMEOUT_MS = 10 * 60 * 1000;

/** Uploads each file through the API, so the real ingestion worker parses, embeds and activates it. */
export async function uploadEvalDocuments(
  config: EvalEnvironment,
  accessToken: string,
  fileNames: string[],
): Promise<Map<string, string>> {
  const documentIds = new Map<string, string>();
  for (const fileName of fileNames) {
    const bytes = await readFile(join(config.documentsDir, fileName));
    const form = new FormData();
    form.append("file", new Blob([bytes]), basename(fileName));
    const response = await fetch(`${config.apiUrl}/documents`, {
      method: "POST",
      headers: { Authorization: `Bearer ${accessToken}` },
      body: form,
    });
    if (!response.ok) throw new Error(`upload of ${fileName} failed (${response.status})`);
    const { documentId } = (await response.json()) as { documentId: string };
    documentIds.set(documentId, fileName);
  }
  await waitUntilReady(config, accessToken, documentIds.size);
  return documentIds;
}

interface ListedDocument {
  latestVersion: { status: string };
}

/** Polls until every uploaded document is ready. A failed version stops the run with a clear error. */
async function waitUntilReady(
  config: EvalEnvironment,
  accessToken: string,
  expected: number,
): Promise<void> {
  const deadline = Date.now() + POLL_TIMEOUT_MS;
  while (Date.now() < deadline) {
    const response = await fetch(`${config.apiUrl}/documents`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (!response.ok)
      throw new Error(`could not read the evaluation documents (${response.status})`);
    const { documents } = (await response.json()) as { documents: ListedDocument[] };
    const statuses = documents.map((document) => document.latestVersion.status);
    if (statuses.includes("failed")) throw new Error("an evaluation document failed to ingest");
    if (documents.length >= expected && statuses.every((status) => status === "ready")) return;
    await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS));
  }
  throw new Error("evaluation documents were not ready before the timeout");
}
