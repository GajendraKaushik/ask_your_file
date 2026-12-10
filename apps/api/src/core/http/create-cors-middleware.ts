import cors from "cors";
import type { RequestHandler } from "express";

/** Only the configured web origins may call the API from a browser; others get no CORS headers. */
export function createCorsMiddleware(allowedOrigins: string[]): RequestHandler {
  return cors({
    origin: allowedOrigins,
    allowedHeaders: ["Authorization", "Content-Type", "X-Request-Id"],
    exposedHeaders: ["X-Request-Id", "Retry-After"],
    maxAge: 600,
  });
}
