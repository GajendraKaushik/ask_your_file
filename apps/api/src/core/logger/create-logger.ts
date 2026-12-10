import { pino, type DestinationStream, type Logger, type LoggerOptions } from "pino";

/**
 * Paths removed from every log line. Logs carry ids, codes and timings only: never tokens,
 * document text, questions or answers.
 */
const SENSITIVE_KEYS = [
  "accessToken",
  "refreshToken",
  "question",
  "answer",
  "content",
  "text",
  "quote",
  "body",
];

// pino's `*` matches exactly one level, so each key is listed at depth 0, 1 and 2.
const REDACTED_LOG_PATHS = [
  "req.headers.authorization",
  "req.headers.cookie",
  'res.headers["set-cookie"]',
  ...SENSITIVE_KEYS.flatMap((key) => [key, `*.${key}`, `*.*.${key}`]),
];

export function createLogger(
  level: LoggerOptions["level"],
  destination?: DestinationStream,
): Logger {
  const options: LoggerOptions = {
    level,
    redact: { paths: REDACTED_LOG_PATHS, remove: true },
  };
  return destination ? pino(options, destination) : pino(options);
}
