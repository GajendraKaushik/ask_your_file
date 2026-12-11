import express, { type Express, type Request, type Response } from "express";
import { pinoHttp } from "pino-http";
import type { Logger } from "pino";
import type { AppConfig } from "./core/config/load-config.js";
import { AppError } from "./core/errors/app-error.js";
import { createErrorMiddleware } from "./core/errors/error-middleware.js";
import { assignRequestId } from "./core/http/assign-request-id.js";
import { createCorsMiddleware } from "./core/http/create-cors-middleware.js";
import { createIpRateLimiter } from "./core/http/create-ip-rate-limiter.js";
import { createSecurityHeadersMiddleware } from "./core/http/create-security-headers-middleware.js";
import type { UserScopedDbClientFactory } from "./core/supabase/create-user-scoped-db-client-factory.js";
import { createAccountRouter } from "./modules/account/account.routes.js";
import { createAuthRouter } from "./modules/auth/auth.routes.js";
import { createRequireAuth } from "./modules/auth/require-auth.js";
import type { AccessTokenVerifier } from "./modules/auth/verify-access-token.js";
import { createChatHistoryRouter } from "./modules/chat/chat-history.routes.js";
import { createChatRouter } from "./modules/chat/chat.routes.js";
import type { LlmChain } from "./modules/llm/create-fallback-llm-chain.js";
import type { RetrieveEvidence } from "./modules/chat/answer-question.service.js";
import { createDocumentsRouter } from "./modules/documents/documents.routes.js";
import { createVersionsRouter } from "./modules/versions/versions.routes.js";
import { createUsageRouter } from "./modules/usage/usage.routes.js";

const JSON_BODY_LIMIT = "32kb";

interface AppDependencies {
  config: AppConfig;
  logger: Logger;
  verifyAccessToken: AccessTokenVerifier;
  createUserDbClient: UserScopedDbClientFactory;
  answering: { chain: LlmChain; retrieve: RetrieveEvidence };
}

export function buildApp({
  config,
  logger,
  verifyAccessToken,
  createUserDbClient,
  answering,
}: AppDependencies): Express {
  const requireAuth = createRequireAuth(verifyAccessToken);
  const app = express();
  app.set("trust proxy", 1);

  app.use(assignRequestId);
  app.use(pinoHttp<Request, Response>({ logger, genReqId: (request) => request.requestId }));
  app.use(createSecurityHeadersMiddleware());
  app.use(createCorsMiddleware(config.WEB_ORIGINS));

  app.get("/health", (_request, response) => {
    response.json({ status: "ok" });
  });

  // After /health so uptime pings are never throttled, and before body parsing so
  // malformed or oversized bodies still count towards the limit.
  app.use(createIpRateLimiter(config.RATE_LIMIT_REQUESTS_PER_MINUTE));
  app.use(express.json({ limit: JSON_BODY_LIMIT }));

  // Everything below requires a signed-in user, so a new router can't forget the guard.
  app.use(requireAuth);
  app.use(createAuthRouter());
  app.use(createDocumentsRouter(createUserDbClient, logger));
  app.use(createVersionsRouter(createUserDbClient));
  app.use(createUsageRouter(createUserDbClient));
  app.use(createChatHistoryRouter(createUserDbClient));
  app.use(createAccountRouter(config, logger));
  app.use(
    createChatRouter({
      createUserDbClient,
      chain: answering.chain,
      retrieve: answering.retrieve,
      logger,
    }),
  );

  app.use((_request, _response, next) => next(new AppError("ROUTE_NOT_FOUND")));
  app.use(createErrorMiddleware());
  return app;
}
