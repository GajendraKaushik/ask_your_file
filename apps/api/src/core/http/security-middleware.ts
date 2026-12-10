import cors from "cors";
import type { RequestHandler } from "express";
import { rateLimit } from "express-rate-limit";
import helmet from "helmet";
import { AppError } from "../errors/app-error.js";

const IP_RATE_LIMIT_WINDOW_MS = 60_000;
const IP_RATE_LIMIT_REQUESTS_PER_WINDOW = 120;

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

export function createIpRateLimiter(): RequestHandler {
  return rateLimit({
    windowMs: IP_RATE_LIMIT_WINDOW_MS,
    limit: IP_RATE_LIMIT_REQUESTS_PER_WINDOW,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    handler: (_request, _response, next) => next(new AppError("RATE_LIMITED")),
  });
}
