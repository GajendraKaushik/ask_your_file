import { buildApp } from "./app.js";
import { loadConfig } from "./core/config/load-config.js";
import { createLogger } from "./core/logger/create-logger.js";
import { createUserScopedDbClientFactory } from "./core/supabase/create-user-scoped-db-client-factory.js";
import { createSupabaseAccessTokenVerifier } from "./modules/auth/create-supabase-access-token-verifier.js";
import { createCrossEncoderReranker } from "./core/models/reranking-model.js";
import { createEmbeddingModel } from "./core/models/embedding-model.js";
import { createLlmChainFromConfig } from "./modules/llm/create-llm-chain-from-config.js";
import { createEvidenceRetriever } from "./modules/retrieval/create-evidence-retriever.js";
import { startIngestionWorkerFromConfig } from "./modules/ingestion/worker/start-ingestion-worker-from-config.js";

const SHUTDOWN_GRACE_PERIOD_MS = 10_000;

const config = loadConfig();
const logger = createLogger(config.LOG_LEVEL);
const supabaseConnection = {
  supabaseUrl: config.SUPABASE_URL,
  supabasePublishableKey: config.SUPABASE_PUBLISHABLE_KEY,
};
const app = buildApp({
  config,
  logger,
  verifyAccessToken: createSupabaseAccessTokenVerifier(supabaseConnection),
  createUserDbClient: createUserScopedDbClientFactory(supabaseConnection),
  answering: {
    chain: createLlmChainFromConfig(config),
    retrieve: createEvidenceRetriever({
      embedder: createEmbeddingModel(),
      reranker: createCrossEncoderReranker(),
    }),
  },
});

const ingestionWorker = startIngestionWorkerFromConfig(config, logger);

const server = app.listen(config.PORT, (error) => {
  if (error) {
    logger.fatal({ err: error, port: config.PORT }, "api failed to listen");
    process.exit(1);
  }
  logger.info({ port: config.PORT }, "api listening");
});

function shutDownGracefully(signal: NodeJS.Signals): void {
  logger.info({ signal }, "shutting down");
  setTimeout(() => process.exit(1), SHUTDOWN_GRACE_PERIOD_MS).unref();
  void ingestionWorker.stop().then(() => server.close(() => process.exit(0)));
}

process.on("SIGTERM", shutDownGracefully);
process.on("SIGINT", shutDownGracefully);
