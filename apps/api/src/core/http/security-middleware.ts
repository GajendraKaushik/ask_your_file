import cors from "cors";
import type { RequestHandler } from "express";
import { rateLimit } from "express-rate-limit";
import helmet from "helmet";
import { AppError } from "../errors/app-error.js";

const ONE_MINUTE_MS = 60_000;

export function createSecurityHeadersMiddleware(): RequestHandler {
  return helmet();
}

/** Only the configured web origins may call the API from a browser; others get no CORS headers. */
export function createCorsMiddleware(allowedOrigins: string[]): RequestHandler {
  return cors({
    origin: allowedOrigins,
    allowedHeaders: ["Authorization", "Content-Type", "X-Request-Id"],
    exposedHeaders: ["X-Request-Id", "Retry-After"],
    maxAge: 600,
  });
}

export function createIpRateLimiter(requestsPerMinute: number): RequestHandler {
  return rateLimit({
    windowMs: ONE_MINUTE_MS,
    limit: requestsPerMinute,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    handler: (_request, _response, next) => next(new AppError("RATE_LIMITED")),
  });
}
