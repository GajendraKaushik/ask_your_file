import type { SupabaseClient } from "@supabase/supabase-js";
import type { Logger } from "pino";
import { buildApp } from "../app.js";
import { loadConfig } from "../core/config/load-config.js";
import { createLogger } from "../core/logger/create-logger.js";
import { AppError } from "../core/errors/app-error.js";
import type { UserScopedDbClientFactory } from "../core/supabase/create-user-scoped-db-client-factory.js";
import type { AccessTokenVerifier } from "../modules/auth/verify-access-token.js";
import { createFallbackLlmChain } from "../modules/llm/create-fallback-llm-chain.js";

export const TEST_WEB_ORIGIN = "http://localhost:3000";
export const TEST_USER_ID = "6f1c2d3e-4b5a-4c7d-8e9f-0a1b2c3d4e5f";
export const TEST_ACCESS_TOKEN = "valid-test-token";

/** A complete, valid environment for tests; override single variables per test. */
export const TEST_ENVIRONMENT: NodeJS.ProcessEnv = {
  NODE_ENV: "test",
  WEB_ORIGINS: TEST_WEB_ORIGIN,
  SUPABASE_URL: "https://test-project.supabase.co",
  SUPABASE_PUBLISHABLE_KEY: "test-publishable-key",
  SUPABASE_SECRET_KEY: "test-secret-key",
};

/** Accepts only TEST_ACCESS_TOKEN, as TEST_USER_ID. */
const acceptTestTokenOnly: AccessTokenVerifier = async (accessToken) => {
  if (accessToken !== TEST_ACCESS_TOKEN) throw new AppError("UNAUTHENTICATED");
  return { userId: TEST_USER_ID };
};

/** Unit tests have no database: any attempt to use one fails loudly instead of hanging. */
const refuseDatabaseAccess: UserScopedDbClientFactory = () =>
  new Proxy({} as SupabaseClient, {
    get: () => {
      throw new Error("unit tests have no database; inject a fake for this path");
    },
  });

interface TestAppOptions {
  environment?: NodeJS.ProcessEnv;
  logger?: Logger;
}

export function buildTestApp({ environment = {}, logger }: TestAppOptions = {}) {
  return buildApp({
    config: loadConfig({ ...TEST_ENVIRONMENT, ...environment }),
    logger: logger ?? createLogger("silent"),
    verifyAccessToken: acceptTestTokenOnly,
    createUserDbClient: refuseDatabaseAccess,
    answering: {
      chain: createFallbackLlmChain([]),
      retrieve: async () => {
        throw new Error("unit tests have no retrieval; inject a fake for this path");
      },
    },
  });
}
