import {
  documentListResponseSchema,
  uploadDocumentResponseSchema,
  type DocumentSummary,
  type UploadDocumentResponse,
} from "@cwyd/shared";
import { ApiRequestError, ApiUnreachableError, codeFromErrorBody } from "../../lib/api/api-error";
import { apiRequest } from "../../lib/api/api-request";
import { sendWithSession } from "../../lib/api/send-with-session";
import { publicEnv } from "../../lib/public-env";

/** Long enough for a 20 MB file on a slow connection; a stalled upload is reported instead of hanging. */
const UPLOAD_TIMEOUT_MS = 5 * 60 * 1000;

export async function listDocuments(): Promise<DocumentSummary[]> {
  const response = await apiRequest("/documents");
  await throwIfNotOk(response);
  return documentListResponseSchema.parse(await response.json()).documents;
}

export async function deleteDocument(documentId: string): Promise<void> {
  const response = await apiRequest(`/documents/${documentId}`, { method: "DELETE" });
  await throwIfNotOk(response);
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

async function throwIfNotOk(response: Response): Promise<void> {
  if (response.ok) return;
  const body: unknown = await response.json().catch(() => undefined);
  throw new ApiRequestError(codeFromErrorBody(body), response.status);
}
