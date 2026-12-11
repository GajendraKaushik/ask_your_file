import { versionChangesResponseSchema, versionDecisionRequestSchema } from "@cwyd/shared";
import { Router } from "express";
import { z } from "zod";
import type { UserScopedDbClientFactory } from "../../core/supabase/create-user-scoped-db-client-factory.js";
import { getAuthContext } from "../auth/require-auth.js";
import { parseDocumentId } from "../documents/parse-document-id.js";
import { getVersionChanges, keepSeparate, replaceWithNewVersion } from "./versions.service.js";

const changesQuerySchema = z.object({ previousDocumentId: z.uuid().optional() });

export function createVersionsRouter(createUserDbClient: UserScopedDbClientFactory): Router {
  const router = Router();

  router.get("/documents/:documentId/changes", async (request, response) => {
    const documentId = parseDocumentId(request.params.documentId);
    const { previousDocumentId } = changesQuerySchema.parse(request.query);
    const db = createUserDbClient(getAuthContext(request).accessToken);
    const changes = await getVersionChanges(db, documentId, previousDocumentId);
    response.status(200).json(versionChangesResponseSchema.parse({ changes }));
  });

  router.post("/documents/:documentId/keep-separate", async (request, response) => {
    const documentId = parseDocumentId(request.params.documentId);
    const { previousDocumentId } = versionDecisionRequestSchema.parse(request.body);
    const db = createUserDbClient(getAuthContext(request).accessToken);
    await keepSeparate(db, documentId, previousDocumentId);
    response.status(204).end();
  });

  router.post("/documents/:documentId/replace-previous", async (request, response) => {
    const documentId = parseDocumentId(request.params.documentId);
    const { previousDocumentId } = versionDecisionRequestSchema.parse(request.body);
    const db = createUserDbClient(getAuthContext(request).accessToken);
    await replaceWithNewVersion(db, documentId, previousDocumentId);
    response.status(204).end();
  });

  return router;
}
