import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { buildApp } from "../../app.js";
import { loadConfig } from "../../core/config/load-config.js";
import { createLogger } from "../../core/logger/create-logger.js";
import { createSupabaseAccessTokenVerifier } from "../../modules/auth/create-supabase-access-token-verifier.js";
import { TEST_ENVIRONMENT } from "../build-test-app.js";
import {
  buildUniformTestEmbedding,
  createTestResourceRegistry,
  createTwoTenantFixture,
  readIsolationEnvironment,
  type TwoTenantFixture,
} from "./create-two-tenant-fixture.js";

const isolationEnvironment = readIsolationEnvironment();
if (!isolationEnvironment && process.env.CI) {
  throw new Error("TEST_SUPABASE_* must be set in CI; the isolation suite may never be skipped there.");
}
const SETUP_TIMEOUT_MS = 60_000;

/**
 * Cross-tenant checks against a real Supabase stack: user B attacks user A's data through the API
 * and directly through Supabase with B's own token. Skipped locally unless TEST_SUPABASE_* is set.
 */
describe.skipIf(!isolationEnvironment)("tenant isolation (real Supabase)", () => {
  let fixture: TwoTenantFixture;
  const registry = isolationEnvironment ? createTestResourceRegistry(isolationEnvironment) : null;

  beforeAll(async () => {
    if (!isolationEnvironment || !registry) return;
    fixture = await createTwoTenantFixture(isolationEnvironment, registry);
  }, SETUP_TIMEOUT_MS);

  afterAll(async () => {
    await registry?.removeAll();
  }, SETUP_TIMEOUT_MS);

  function buildRealApp() {
    if (!isolationEnvironment) throw new Error("isolation environment missing");
    return buildApp({
      config: loadConfig({
        ...TEST_ENVIRONMENT,
        SUPABASE_URL: isolationEnvironment.supabaseUrl,
        SUPABASE_PUBLISHABLE_KEY: isolationEnvironment.supabasePublishableKey,
      }),
      logger: createLogger("silent"),
      verifyAccessToken: createSupabaseAccessTokenVerifier(isolationEnvironment),
    });
  }

  it("identifies each user only as themselves through the API", async () => {
    const response = await request(buildRealApp())
      .get(`/me?userId=${fixture.tenantA.userId}`)
      .set("Authorization", `Bearer ${fixture.tenantB.accessToken}`);
    expect(response.status).toBe(200);
    expect(response.body.userId).toBe(fixture.tenantB.userId);
  });

  it("hides user A's documents from user B", async () => {
    const { data: visibleDocuments, error } = await fixture.tenantB.db
      .from("documents")
      .select("id")
      .eq("id", fixture.tenantA.documentId);
    expect(error).toBeNull();
    expect(visibleDocuments).toEqual([]);
  });

  it("hides user A's passages from user B", async () => {
    const { data: visibleChunks, error } = await fixture.tenantB.db
      .from("chunks")
      .select("id")
      .eq("document_id", fixture.tenantA.documentId);
    expect(error).toBeNull();
    expect(visibleChunks).toEqual([]);
  });

  it("never returns user A's passages in user B's search", async () => {
    const { data: searchResults, error } = await fixture.tenantB.db.rpc("search_chunks_hybrid", {
      query_embedding: buildUniformTestEmbedding(),
      query_text: fixture.tenantA.secretPhrase,
      match_count: 20,
    });
    expect(error).toBeNull();
    const returnedContent = (searchResults ?? []).map((row: { content: string }) => row.content);
    expect(returnedContent).not.toContain(fixture.tenantA.secretPhrase);
  });

  it("refuses to let user B download user A's file", async () => {
    const { data: downloadedFile, error } = await fixture.tenantB.db.storage
      .from("documents")
      .download(fixture.tenantA.storagePath);
    expect(downloadedFile).toBeNull();
    expect(error).not.toBeNull();
  });

  it("refuses to let user B delete user A's document", async () => {
    await fixture.tenantB.db.from("documents").delete().eq("id", fixture.tenantA.documentId);
    const { data: remainingDocuments } = await fixture.tenantA.db
      .from("documents")
      .select("id")
      .eq("id", fixture.tenantA.documentId);
    expect(remainingDocuments).toHaveLength(1);
  });

  it("refuses to let user B create a document owned by user A", async () => {
    const { error } = await fixture.tenantB.db
      .from("documents")
      .insert({ user_id: fixture.tenantA.userId, title: "forged" });
    expect(error).not.toBeNull();
  });
});
