import {
  createRemoteJWKSet,
  errors as joseErrors,
  jwtVerify,
  type JWTVerifyGetKey,
} from "jose";
import { AppError } from "../../core/errors/app-error.js";

export interface VerifiedIdentity {
  userId: string;
}

export type AccessTokenVerifier = (accessToken: string) => Promise<VerifiedIdentity>;

/** Fallback for projects still signing with a shared secret: asks Supabase Auth to validate. */
export type FetchUserIdFromAuthServer = (accessToken: string) => Promise<string | null>;

interface AccessTokenVerifierDependencies {
  supabaseUrl: string;
  fetchUserIdFromAuthServer: FetchUserIdFromAuthServer;
  /** Defaults to the project's public JWKS endpoint; injectable for tests. */
  signingKeys?: JWTVerifyGetKey;
}

const SUPABASE_ACCESS_TOKEN_AUDIENCE = "authenticated";

function isUnknownSigningKeyError(error: unknown): boolean {
  return (
    error instanceof joseErrors.JWKSNoMatchingKey ||
    error instanceof joseErrors.JOSEAlgNotAllowed
  );
}

/**
 * Verifies a Supabase access token locally against the project's published signing keys
 * (no network call per request once the keys are cached).
 */
export function createAccessTokenVerifier({
  supabaseUrl,
  fetchUserIdFromAuthServer,
  signingKeys = createRemoteJWKSet(new URL(`${supabaseUrl}/auth/v1/.well-known/jwks.json`)),
}: AccessTokenVerifierDependencies): AccessTokenVerifier {
  const expectedIssuer = `${supabaseUrl}/auth/v1`;

  return async (accessToken) => {
    try {
      const { payload } = await jwtVerify(accessToken, signingKeys, {
        audience: SUPABASE_ACCESS_TOKEN_AUDIENCE,
        issuer: expectedIssuer,
      });
      if (!payload.sub) {
        throw new AppError("UNAUTHENTICATED", { internalDetail: "token has no subject" });
      }
      return { userId: payload.sub };
    } catch (error) {
      if (error instanceof AppError) throw error;
      if (isUnknownSigningKeyError(error)) {
        const userId = await fetchUserIdFromAuthServer(accessToken);
        if (userId) return { userId };
      }
      throw new AppError("UNAUTHENTICATED", { cause: error });
    }
  };
}
