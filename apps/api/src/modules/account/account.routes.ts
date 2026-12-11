import { Router } from "express";
import type { Logger } from "pino";
import type { AppConfig } from "../../core/config/load-config.js";
import { createDeletionFailureLogger } from "../../core/deletion/create-deletion-failure-logger.js";
import { createServiceDbClient } from "../../core/supabase/create-service-db-client.js";
import { getAuthContext } from "../auth/require-auth.js";
import { deleteAccount } from "./account.service.js";

/** The only route that uses the service client on a request path; the user id still comes only from the verified token. */
export function createAccountRouter(config: AppConfig, logger: Logger): Router {
  const router = Router();
  const db = createServiceDbClient({
    supabaseUrl: config.SUPABASE_URL,
    supabaseSecretKey: config.SUPABASE_SECRET_KEY,
  });
  router.delete("/account", async (request, response) => {
    const { userId } = getAuthContext(request);
    const onAttemptFailed = createDeletionFailureLogger(logger, { userId });
    response.status(200).json(await deleteAccount(db, userId, onAttemptFailed));
  });
  return router;
}
