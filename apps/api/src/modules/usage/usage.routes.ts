import { Router } from "express";
import type { UserScopedDbClientFactory } from "../../core/supabase/create-user-scoped-db-client-factory.js";
import { getAuthContext } from "../auth/require-auth.js";
import { getUserQuota } from "./usage.repository.js";

export function createUsageRouter(createUserDbClient: UserScopedDbClientFactory): Router {
  const router = Router();

  router.get("/usage", async (request, response) => {
    const db = createUserDbClient(getAuthContext(request).accessToken);
    response.json(await getUserQuota(db));
  });

  return router;
}
