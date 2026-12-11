import type { Logger } from "pino";
import type { AppConfig } from "../../../core/config/load-config.js";
import { createServiceDbClient } from "../../../core/supabase/create-service-db-client.js";
import { createEmbeddingModel } from "../../../core/models/embedding-model.js";
import { toIngestionEmbedder } from "../stages/embed/to-ingestion-embedder.js";
import { startIngestionWorker, type RunningIngestionWorker } from "./start-ingestion-worker.js";
import { runIngestionPipeline } from "./run-ingestion-pipeline.js";

const POLL_INTERVAL_MS = 2000;
/** A job whose worker has not refreshed its lock for this long is treated as abandoned. */
const STALE_AFTER_SECONDS = 600;

/** Starts the worker that both the API process and the standalone worker entry point run. */
export function startIngestionWorkerFromConfig(
  config: AppConfig,
  logger: Logger,
): RunningIngestionWorker {
  const db = createServiceDbClient({
    supabaseUrl: config.SUPABASE_URL,
    supabaseSecretKey: config.SUPABASE_SECRET_KEY,
  });
  const embedder = toIngestionEmbedder(createEmbeddingModel());
  return startIngestionWorker({
    db,
    logger,
    pollIntervalMs: POLL_INTERVAL_MS,
    staleAfterSeconds: STALE_AFTER_SECONDS,
    processJob: (job) => runIngestionPipeline(job, { db, embedder }),
  });
}
