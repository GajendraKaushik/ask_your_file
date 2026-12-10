import type { Request, RequestHandler } from "express";
import { AppError } from "../../core/errors/app-error.js";
import type { AccessTokenVerifier } from "./verify-access-token.js";

export interface AuthContext {
  userId: string;
  accessToken: string;
}

const BEARER_PREFIX = "Bearer ";

function readBearerToken(request: Request): string | null {
  const header = request.get("authorization");
  if (!header?.startsWith(BEARER_PREFIX)) return null;
  const token = header.slice(BEARER_PREFIX.length).trim();
  return token.length > 0 ? token : null;
}

/** Rejects the request unless it carries a valid access token; identity comes only from it. */
export function createRequireAuth(verifyAccessToken: AccessTokenVerifier): RequestHandler {
  return async (request, _response, next) => {
    const accessToken = readBearerToken(request);
    if (!accessToken) throw new AppError("UNAUTHENTICATED", { internalDetail: "no bearer token" });
    const { userId } = await verifyAccessToken(accessToken);
    request.auth = { userId, accessToken };
    next();
  };
}

/** Reads the identity set by requireAuth; throws if a route forgot to mount it. */
export function getAuthContext(request: Request): AuthContext {
  if (!request.auth) {
    throw new AppError("UNAUTHENTICATED", { internalDetail: "route is missing requireAuth" });
  }
  return request.auth;
}
