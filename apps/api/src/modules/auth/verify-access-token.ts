import {
  createRemoteJWKSet,
  decodeProtectedHeader,
  errors as joseErrors,
  jwtVerify,
  type JWTVerifyGetKey,
} from "jose";
import { AppError } from "../../core/errors/app-error.js";

export interface VerifiedIdentity {
  userId: string;
}

export type AccessTokenVerifier = (accessToken: string) => Promise<VerifiedIdentity>;

/** Asks Supabase Auth who owns a token; used when the token can't be verified locally. */
export type FetchUserIdFromAuthServer = (accessToken: string) => Promise<string | null>;

interface AccessTokenVerifierDependencies {
  supabaseUrl: string;
  fetchUserIdFromAuthServer: FetchUserIdFromAuthServer;
  /** Defaults to the project's public JWKS endpoint; injectable for tests. */
  signingKeys?: JWTVerifyGetKey;
}

const SUPABASE_ACCESS_TOKEN_AUDIENCE = "authenticated";
const ASYMMETRIC_SIGNING_ALGORITHMS = ["ES256", "RS256"];

/** Projects on the legacy shared JWT secret sign with HS256, which a public key set can't verify. */
function isSignedWithSharedSecret(accessToken: string): boolean {
  try {
    return decodeProtectedHeader(accessToken).alg?.startsWith("HS") ?? false;
  } catch {
    return false;
  }
}

async function requireUserIdFromAuthServer(
  fetchUserIdFromAuthServer: FetchUserIdFromAuthServer,
  accessToken: string,
): Promise<VerifiedIdentity> {
  const userId = await fetchUserIdFromAuthServer(accessToken);
  if (!userId) {
    throw new AppError("UNAUTHENTICATED", { internalDetail: "auth server rejected the token" });
  }
  return { userId };
}

/**
 * Verifies a Supabase access token locally against the project's published signing keys (no
 * network call per request once keys are cached). Shared-secret tokens and tokens signed by a
 * key we haven't seen yet are checked with Supabase Auth instead.
 */
export function createAccessTokenVerifier({
  supabaseUrl,
  fetchUserIdFromAuthServer,
  signingKeys = createRemoteJWKSet(new URL(`${supabaseUrl}/auth/v1/.well-known/jwks.json`)),
}: AccessTokenVerifierDependencies): AccessTokenVerifier {
  const expectedIssuer = `${supabaseUrl}/auth/v1`;

  return async (accessToken) => {
    if (isSignedWithSharedSecret(accessToken)) {
      return requireUserIdFromAuthServer(fetchUserIdFromAuthServer, accessToken);
    }
    try {
      const { payload } = await jwtVerify(accessToken, signingKeys, {
        algorithms: ASYMMETRIC_SIGNING_ALGORITHMS,
        audience: SUPABASE_ACCESS_TOKEN_AUDIENCE,
        issuer: expectedIssuer,
      });
      if (!payload.sub) {
        throw new AppError("UNAUTHENTICATED", { internalDetail: "token has no subject" });
      }
      return { userId: payload.sub };
    } catch (error) {
      if (error instanceof AppError) throw error;
      if (error instanceof joseErrors.JWKSNoMatchingKey) {
        return requireUserIdFromAuthServer(fetchUserIdFromAuthServer, accessToken);
      }
      throw new AppError("UNAUTHENTICATED", { cause: error });
    }
  };
}
