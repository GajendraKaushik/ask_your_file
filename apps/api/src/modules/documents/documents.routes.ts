import { MAX_UPLOAD_BYTES, type DocumentListResponse } from "@cwyd/shared";
import { Router, type RequestHandler } from "express";
import multer, { MulterError } from "multer";
import { z } from "zod";
import type { Logger } from "pino";
import { createDeletionFailureLogger } from "../../core/deletion/create-deletion-failure-logger.js";
import { AppError } from "../../core/errors/app-error.js";
import type { UserScopedDbClientFactory } from "../../core/supabase/create-user-scoped-db-client-factory.js";
import { getAuthContext } from "../auth/require-auth.js";
import {
  deleteDocumentCompletely,
  getDocument,
  getDocumentFileUrl,
  listDocuments,
  uploadDocument,
} from "./documents.service.js";

/** Generous on purpose: long names are shortened by toDocumentTitle, not rejected. */
const MAX_RAW_TITLE_LENGTH = 1024;

const uploadFieldsSchema = z.object({
  title: z.string().trim().min(1).max(MAX_RAW_TITLE_LENGTH).optional(),
  replaceDocumentId: z.uuid().optional(),
});

const documentIdSchema = z.uuid();

const fileUrlQuerySchema = z.object({
  versionNumber: z.coerce.number().int().positive().optional(),
});

const parseSingleFile = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_UPLOAD_BYTES, files: 1, fields: 4 },
}).single("file");

/** Runs multer and turns its errors into the API's error codes. */
const receiveSingleFile: RequestHandler = (request, response, next) => {
  parseSingleFile(request, response, (error: unknown) => {
    if (error instanceof MulterError) {
      const code = error.code === "LIMIT_FILE_SIZE" ? "FILE_TOO_LARGE" : "VALIDATION_FAILED";
      next(new AppError(code, { internalDetail: error.code }));
      return;
    }
    next(error);
  });
};

/** Ids that aren't UUIDs can't exist, so they are reported as "not found", never as 400. */
function parseDocumentId(rawDocumentId: string | undefined): string {
  const parsed = documentIdSchema.safeParse(rawDocumentId);
  if (!parsed.success) throw new AppError("DOCUMENT_NOT_FOUND");
  return parsed.data;
}

export function createDocumentsRouter(
  createUserDbClient: UserScopedDbClientFactory,
  logger: Logger,
): Router {
  const router = Router();

  router.post("/documents", receiveSingleFile, async (request, response) => {
    if (!request.file) throw new AppError("FILE_REQUIRED");
    const fields = uploadFieldsSchema.parse(request.body);
    const db = createUserDbClient(getAuthContext(request).accessToken);
    const result = await uploadDocument(db, {
      fileBuffer: request.file.buffer,
      fileName: request.file.originalname,
      title: fields.title,
      replaceDocumentId: fields.replaceDocumentId,
    });
    response.status(202).json(result);
  });

  router.get("/documents", async (request, response) => {
    const db = createUserDbClient(getAuthContext(request).accessToken);
    const body: DocumentListResponse = { documents: await listDocuments(db) };
    response.json(body);
  });

  router.get("/documents/:documentId", async (request, response) => {
    const documentId = parseDocumentId(request.params.documentId);
    const db = createUserDbClient(getAuthContext(request).accessToken);
    response.json(await getDocument(db, documentId));
  });

  router.get("/documents/:documentId/file-url", async (request, response) => {
    const documentId = parseDocumentId(request.params.documentId);
    const query = fileUrlQuerySchema.safeParse(request.query);
    if (!query.success) throw new AppError("VALIDATION_FAILED");
    const db = createUserDbClient(getAuthContext(request).accessToken);
    response.json(await getDocumentFileUrl(db, documentId, query.data.versionNumber));
  });

  router.delete("/documents/:documentId", async (request, response) => {
    const documentId = parseDocumentId(request.params.documentId);
    const db = createUserDbClient(getAuthContext(request).accessToken);
    const onAttemptFailed = createDeletionFailureLogger(logger, { documentId });
    response.status(200).json(await deleteDocumentCompletely(db, documentId, onAttemptFailed));
  });

  return router;
}
