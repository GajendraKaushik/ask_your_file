import { buildApp } from "./app.js";
import { loadConfig } from "./core/config/load-config.js";
import { createLogger } from "./core/logger/create-logger.js";

const SHUTDOWN_GRACE_PERIOD_MS = 10_000;

const config = loadConfig();
const logger = createLogger(config.LOG_LEVEL);
const app = buildApp({ config, logger });

const server = app.listen(config.PORT, (error) => {
  if (error) {
    logger.fatal({ err: error, port: config.PORT }, "api failed to listen");
    process.exit(1);
  }
  logger.info({ port: config.PORT }, "api listening");
});

function shutDownGracefully(signal: NodeJS.Signals): void {
  logger.info({ signal }, "shutting down");
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(1), SHUTDOWN_GRACE_PERIOD_MS).unref();
}

process.on("SIGTERM", shutDownGracefully);
process.on("SIGINT", shutDownGracefully);
