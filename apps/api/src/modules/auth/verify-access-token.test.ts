import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT, type JWK } from "jose";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { createAccessTokenVerifier } from "./verify-access-token.js";

const SUPABASE_URL = "https://test-project.supabase.co";
const ISSUER = `${SUPABASE_URL}/auth/v1`;
const USER_ID = "6f1c2d3e-4b5a-4c7d-8e9f-0a1b2c3d4e5f";
const KEY_ID = "test-key";

let privateKey: Awaited<ReturnType<typeof generateKeyPair>>["privateKey"];
let publicJwk: JWK;

beforeAll(async () => {
  const keyPair = await generateKeyPair("ES256");
  privateKey = keyPair.privateKey;
  publicJwk = { ...(await exportJWK(keyPair.publicKey)), kid: KEY_ID, alg: "ES256" };
});

function signToken(
  claims: { sub?: string; aud?: string; iss?: string; exp?: string },
  keyId = KEY_ID,
): Promise<string> {
  const token = new SignJWT({}).setProtectedHeader({ alg: "ES256", kid: keyId }).setIssuedAt();
  if (claims.sub) token.setSubject(claims.sub);
  token.setAudience(claims.aud ?? "authenticated");
  token.setIssuer(claims.iss ?? ISSUER);
  token.setExpirationTime(claims.exp ?? "1h");
  return token.sign(privateKey);
}

function createVerifier(
  fetchUserIdFromAuthServer = vi.fn(async (): Promise<string | null> => null),
) {
  return createAccessTokenVerifier({
    supabaseUrl: SUPABASE_URL,
    fetchUserIdFromAuthServer,
    signingKeys: createLocalJWKSet({ keys: [publicJwk] }),
  });
}

describe("createAccessTokenVerifier", () => {
  it("returns the token's subject as the user id", async () => {
    const identity = await createVerifier()(await signToken({ sub: USER_ID }));
    expect(identity).toEqual({ userId: USER_ID });
  });

  it("rejects a token issued for another audience", async () => {
    const token = await signToken({ sub: USER_ID, aud: "anon" });
    await expect(createVerifier()(token)).rejects.toMatchObject({ code: "UNAUTHENTICATED" });
  });

  it("rejects a token issued by another project", async () => {
    const token = await signToken({ sub: USER_ID, iss: "https://other.supabase.co/auth/v1" });
    await expect(createVerifier()(token)).rejects.toMatchObject({ code: "UNAUTHENTICATED" });
  });

  it("rejects an expired token", async () => {
    const token = await signToken({ sub: USER_ID, exp: "1 second ago" });
    await expect(createVerifier()(token)).rejects.toMatchObject({ code: "UNAUTHENTICATED" });
  });

  it("rejects a token without a subject", async () => {
    await expect(createVerifier()(await signToken({}))).rejects.toMatchObject({
      code: "UNAUTHENTICATED",
    });
  });

  it("asks the auth server when the signing key is unknown", async () => {
    const lookup = vi.fn(async (): Promise<string | null> => USER_ID);
    const token = await signToken({ sub: USER_ID }, "rotated-key");
    expect(await createVerifier(lookup)(token)).toEqual({ userId: USER_ID });
    expect(lookup).toHaveBeenCalledWith(token);
  });

  it("rejects when the auth server does not recognise the token either", async () => {
    const token = await signToken({ sub: USER_ID }, "rotated-key");
    await expect(createVerifier()(token)).rejects.toMatchObject({ code: "UNAUTHENTICATED" });
  });

  it("asks the auth server about tokens signed with a shared secret", async () => {
    const lookup = vi.fn(async (): Promise<string | null> => USER_ID);
    const sharedSecret = new TextEncoder().encode("legacy-shared-jwt-secret-for-tests");
    const token = await new SignJWT({})
      .setProtectedHeader({ alg: "HS256" })
      .setSubject(USER_ID)
      .setAudience("authenticated")
      .setIssuer(ISSUER)
      .setExpirationTime("1h")
      .sign(sharedSecret);

    expect(await createVerifier(lookup)(token)).toEqual({ userId: USER_ID });
    expect(lookup).toHaveBeenCalledWith(token);
  });

  it("rejects a shared-secret token the auth server does not recognise", async () => {
    const token = await new SignJWT({})
      .setProtectedHeader({ alg: "HS256" })
      .setSubject(USER_ID)
      .sign(new TextEncoder().encode("forged-secret-forged-secret-forged"));

    await expect(createVerifier()(token)).rejects.toMatchObject({ code: "UNAUTHENTICATED" });
  });
});
