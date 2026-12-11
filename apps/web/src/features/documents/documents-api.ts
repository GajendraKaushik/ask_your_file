import {
  deletionReceiptSchema,
  versionChangesResponseSchema,
  type VersionChangeSummary,
  type DeletionReceipt,
  documentFileUrlResponseSchema,
  documentListResponseSchema,
  uploadDocumentResponseSchema,
  type DocumentFileUrlResponse,
  type DocumentSummary,
  type UploadDocumentResponse,
} from "@cwyd/shared";
import { ApiRequestError, ApiUnreachableError, codeFromErrorBody } from "../../lib/api/api-error";
import { apiRequest } from "../../lib/api/api-request";
import { sendJson } from "../../lib/api/send-json";
import { sendWithSession } from "../../lib/api/send-with-session";
import { throwIfResponseFailed } from "../../lib/api/throw-if-response-failed";
import { publicEnv } from "../../lib/public-env";

/** Long enough for a 20 MB file on a slow connection; a stalled upload is reported instead of hanging. */
const UPLOAD_TIMEOUT_MS = 5 * 60 * 1000;

export async function listDocuments(): Promise<DocumentSummary[]> {
  const response = await apiRequest("/documents");
  await throwIfResponseFailed(response);
  return documentListResponseSchema.parse(await response.json()).documents;
}

export async function deleteDocument(documentId: string): Promise<DeletionReceipt> {
  const response = await apiRequest(`/documents/${documentId}`, { method: "DELETE" });
  await throwIfResponseFailed(response);
  return deletionReceiptSchema.parse(await response.json());
}

interface UploadOptions {
  title?: string;
  replaceDocumentId?: string;
  onProgress: (percent: number) => void;
}

/** Uses XMLHttpRequest because fetch cannot report upload progress. */
export async function uploadDocument(
  file: File,
  options: UploadOptions,
): Promise<UploadDocumentResponse> {
  const form = new FormData();
  form.append("file", file);
  if (options.title) form.append("title", options.title);
  if (options.replaceDocumentId) form.append("replaceDocumentId", options.replaceDocumentId);
  const result = await sendWithSession((token) =>
    postWithProgress("/documents", form, token, options.onProgress),
  );
  if (result.status < 200 || result.status >= 300) {
    throw new ApiRequestError(codeFromErrorBody(result.body), result.status);
  }
  return uploadDocumentResponseSchema.parse(result.body);
}

interface PostResult {
  status: number;
  body: unknown;
}

function postWithProgress(
  path: string,
  form: FormData,
  token: string,
  onProgress: (percent: number) => void,
): Promise<PostResult> {
  onProgress(0);
  return new Promise<PostResult>((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.open("POST", `${publicEnv.apiUrl}${path}`);
    request.setRequestHeader("authorization", `Bearer ${token}`);
    request.timeout = UPLOAD_TIMEOUT_MS;
    request.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress(Math.round((event.loaded / event.total) * 100));
    };
    request.onload = () =>
      resolve({ status: request.status, body: parseJson(request.responseText) });
    request.onerror = () => reject(new ApiUnreachableError());
    request.ontimeout = () => reject(new ApiUnreachableError());
    request.send(form);
  });
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

export async function getDocumentFileUrl(
  documentId: string,
  versionNumber: number,
): Promise<DocumentFileUrlResponse> {
  const response = await apiRequest(
    `/documents/${documentId}/file-url?versionNumber=${versionNumber}`,
  );
  await throwIfResponseFailed(response);
  return documentFileUrlResponseSchema.parse(await response.json());
}

/** Compares the document's current version with an earlier document, or with the version before it when none is named. */
export async function getDocumentChanges(
  documentId: string,
  previousDocumentId: string | null,
): Promise<VersionChangeSummary | null> {
  const query = previousDocumentId ? `?previousDocumentId=${previousDocumentId}` : "";
  const response = await apiRequest(`/documents/${documentId}/changes${query}`);
  await throwIfResponseFailed(response);
  return versionChangesResponseSchema.parse(await response.json()).changes;
}

export async function keepDocumentSeparate(
  documentId: string,
  previousDocumentId: string,
): Promise<void> {
  const response = await sendJson(`/documents/${documentId}/keep-separate`, "POST", {
    previousDocumentId,
  });
  await throwIfResponseFailed(response);
}

export async function replacePreviousDocument(
  documentId: string,
  previousDocumentId: string,
): Promise<void> {
  const response = await sendJson(`/documents/${documentId}/replace-previous`, "POST", {
    previousDocumentId,
  });
  await throwIfResponseFailed(response);
}
