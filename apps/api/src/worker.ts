import { loadConfig } from "./core/config/load-config.js";
import { createLogger } from "./core/logger/create-logger.js";
import { startIngestionWorkerFromConfig } from "./modules/ingestion/worker/start-ingestion-worker-from-config.js";

const config = loadConfig();
const logger = createLogger(config.LOG_LEVEL);
const ingestionWorker = startIngestionWorkerFromConfig(config, logger);

const SHUTDOWN_GRACE_PERIOD_MS = 10_000;

function stopGracefully(signal: NodeJS.Signals): void {
  logger.info({ signal }, "stopping ingestion worker");
  setTimeout(() => process.exit(1), SHUTDOWN_GRACE_PERIOD_MS).unref();
  void ingestionWorker.stop().then(() => process.exit(0));
}

process.on("SIGTERM", stopGracefully);
process.on("SIGINT", stopGracefully);
