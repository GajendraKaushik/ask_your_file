import { randomUUID } from "node:crypto";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it, onTestFinished } from "vitest";
import { buildApp } from "../../app.js";
import { computeMinHashSignature } from "../../core/similarity/minhash.js";
import { loadConfig } from "../../core/config/load-config.js";
import { createLogger } from "../../core/logger/create-logger.js";
import { createUserScopedDbClientFactory } from "../../core/supabase/create-user-scoped-db-client-factory.js";
import { createFallbackLlmChain } from "../../modules/llm/create-fallback-llm-chain.js";
import { createSupabaseAccessTokenVerifier } from "../../modules/auth/create-supabase-access-token-verifier.js";
import { TEST_ENVIRONMENT } from "../build-test-app.js";
import {
  buildUniformTestEmbedding,
  createTenant,
  createTestResourceRegistry,
  createTwoTenantFixture,
  readIsolationEnvironment,
  type TwoTenantFixture,
} from "./create-two-tenant-fixture.js";

const isolationEnvironment = readIsolationEnvironment();
if (!isolationEnvironment && process.env.CI) {
  throw new Error(
    "TEST_SUPABASE_* must be set in CI; the isolation suite may never be skipped there.",
  );
}
const SETUP_TIMEOUT_MS = 60_000;
const PERMISSION_DENIED = "42501";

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
        SUPABASE_SECRET_KEY: isolationEnvironment.supabaseSecretKey,
      }),
      logger: createLogger("silent"),
      verifyAccessToken: createSupabaseAccessTokenVerifier(isolationEnvironment),
      createUserDbClient: createUserScopedDbClientFactory(isolationEnvironment),
      answering: {
        chain: createFallbackLlmChain([]),
        retrieve: async () => {
          throw new Error("isolation tests do not exercise retrieval");
        },
      },
    });
  }

  it("identifies each user only as themselves through the API", async () => {
    const response = await request(buildRealApp())
      .get(`/me?userId=${fixture.tenantA.userId}`)
      .set("Authorization", `Bearer ${fixture.tenantB.accessToken}`);
    expect(response.status).toBe(200);
    expect(response.body.userId).toBe(fixture.tenantB.userId);
  });

  // Every "B can't" check is paired with an "owner can" check, so a feature that is broken for
  // everyone can't make the suite pass.

  async function searchAs(tenant: TwoTenantFixture["tenantA"], queryText: string) {
    const { data: searchResults, error } = await tenant.db.rpc("search_chunks_hybrid", {
      query_embedding: buildUniformTestEmbedding(),
      query_text: queryText,
      match_count: 20,
    });
    expect(error).toBeNull();
    return (searchResults ?? []) as { content: string; document_id: string }[];
  }

  it("hides user A's documents from user B", async () => {
    const ownView = await fixture.tenantA.db
      .from("documents")
      .select("id")
      .eq("id", fixture.tenantA.documentId);
    const intruderView = await fixture.tenantB.db
      .from("documents")
      .select("id")
      .eq("id", fixture.tenantA.documentId);
    expect(ownView.data).toHaveLength(1);
    expect(intruderView.error).toBeNull();
    expect(intruderView.data).toEqual([]);
  });

  it("hides user A's passages from user B", async () => {
    const ownView = await fixture.tenantA.db
      .from("chunks")
      .select("id")
      .eq("document_id", fixture.tenantA.documentId);
    const intruderView = await fixture.tenantB.db
      .from("chunks")
      .select("id")
      .eq("document_id", fixture.tenantA.documentId);
    expect(ownView.data).toHaveLength(1);
    expect(intruderView.error).toBeNull();
    expect(intruderView.data).toEqual([]);
  });

  it("never returns user A's passages in user B's search", async () => {
    const ownResults = await searchAs(fixture.tenantA, fixture.tenantA.secretPhrase);
    const intruderResults = await searchAs(fixture.tenantB, fixture.tenantA.secretPhrase);

    expect(ownResults.map((row) => row.content)).toContain(fixture.tenantA.secretPhrase);
    expect(intruderResults.map((row) => row.content)).toContain(fixture.tenantB.secretPhrase);
    expect(intruderResults.some((row) => row.document_id === fixture.tenantA.documentId)).toBe(
      false,
    );
  });

  it("refuses to let user B download user A's file", async () => {
    const ownDownload = await fixture.tenantA.db.storage
      .from("documents")
      .download(fixture.tenantA.storagePath);
    const intruderDownload = await fixture.tenantB.db.storage
      .from("documents")
      .download(fixture.tenantA.storagePath);
    expect(ownDownload.error).toBeNull();
    expect(intruderDownload.data).toBeNull();
    expect(intruderDownload.error).not.toBeNull();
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
    const forgedTitle = `forged-${fixture.tenantB.userId}`;
    const { error } = await fixture.tenantB.db
      .from("documents")
      .insert({ user_id: fixture.tenantA.userId, title: forgedTitle });
    const { data: forgedDocuments } = await fixture.admin
      .from("documents")
      .select("id")
      .eq("title", forgedTitle);

    expect(error?.code).toBe(PERMISSION_DENIED);
    expect(forgedDocuments).toEqual([]);
  });

  it("hides user A's version rows (and their storage paths) from user B", async () => {
    const ownView = await fixture.tenantA.db
      .from("document_versions")
      .select("storage_path")
      .eq("document_id", fixture.tenantA.documentId);
    const intruderView = await fixture.tenantB.db
      .from("document_versions")
      .select("storage_path")
      .eq("document_id", fixture.tenantA.documentId);
    expect(ownView.data).toHaveLength(1);
    expect(intruderView.data).toEqual([]);
  });

  it("refuses to let user B rename user A's document", async () => {
    await fixture.tenantB.db
      .from("documents")
      .update({ title: "renamed by B" })
      .eq("id", fixture.tenantA.documentId);
    const { data: renamedDocument } = await fixture.admin
      .from("documents")
      .select("title")
      .eq("id", fixture.tenantA.documentId)
      .single();
    expect(renamedDocument?.title).toBe("Isolation");
  });

  it("refuses to let user B remove user A's file", async () => {
    await fixture.tenantB.db.storage.from("documents").remove([fixture.tenantA.storagePath]);
    const { error } = await fixture.tenantA.db.storage
      .from("documents")
      .download(fixture.tenantA.storagePath);
    expect(error).toBeNull();
  });

  it("refuses to let user B list the files in user A's folder", async () => {
    const ownListing = await fixture.tenantA.db.storage
      .from("documents")
      .list(`${fixture.tenantA.userId}/${fixture.tenantA.documentId}`);
    const intruderListing = await fixture.tenantB.db.storage
      .from("documents")
      .list(`${fixture.tenantA.userId}/${fixture.tenantA.documentId}`);
    expect(ownListing.data).toHaveLength(1);
    expect(intruderListing.data ?? []).toEqual([]);
  });

  it("refuses to let user B upload into user A's folder", async () => {
    const intruderPath = `${fixture.tenantA.userId}/${fixture.tenantA.documentId}/planted.txt`;
    const { error } = await fixture.tenantB.db.storage
      .from("documents")
      .upload(intruderPath, "planted", { contentType: "text/plain" });
    expect(error).not.toBeNull();
  });

  it("saves an upload under the caller even when the request names another user", async () => {
    const response = await request(buildRealApp())
      .post("/documents")
      .set("Authorization", `Bearer ${fixture.tenantB.accessToken}`)
      .field("userId", fixture.tenantA.userId)
      .field("user_id", fixture.tenantA.userId)
      .attach("file", Buffer.from(`owned by B ${fixture.tenantB.userId}`), "ownership.txt");
    expect(response.status).toBe(202);
    const uploadedPath = `${fixture.tenantB.userId}/${response.body.documentId}/v1.txt`;
    onTestFinished(async () => {
      await fixture.admin.storage.from("documents").remove([uploadedPath]);
    });

    const { data: uploadedDocument } = await fixture.admin
      .from("documents")
      .select("user_id")
      .eq("id", response.body.documentId)
      .single();
    expect(uploadedDocument?.user_id).toBe(fixture.tenantB.userId);
  });
  it("answers 404 when user B asks the API for user A's document", async () => {
    const ownResponse = await request(buildRealApp())
      .get(`/documents/${fixture.tenantA.documentId}`)
      .set("Authorization", `Bearer ${fixture.tenantA.accessToken}`);
    const intruderResponse = await request(buildRealApp())
      .get(`/documents/${fixture.tenantA.documentId}`)
      .set("Authorization", `Bearer ${fixture.tenantB.accessToken}`);
    expect(ownResponse.status).toBe(200);
    expect(intruderResponse.status).toBe(404);
    expect(intruderResponse.body.code).toBe("DOCUMENT_NOT_FOUND");
  });

  it("lists only the caller's own documents", async () => {
    const response = await request(buildRealApp())
      .get("/documents")
      .set("Authorization", `Bearer ${fixture.tenantB.accessToken}`);
    const listedIds = (response.body.documents as { id: string }[]).map((document) => document.id);
    expect(listedIds).toContain(fixture.tenantB.documentId);
    expect(listedIds).not.toContain(fixture.tenantA.documentId);
  });

  it("refuses to let user B upload a new version of user A's document", async () => {
    const response = await request(buildRealApp())
      .post("/documents")
      .set("Authorization", `Bearer ${fixture.tenantB.accessToken}`)
      .field("replaceDocumentId", fixture.tenantA.documentId)
      .attach("file", Buffer.from(`hijack attempt ${fixture.tenantB.userId}`), "hijack.txt");
    const { data: versionsOfA } = await fixture.admin
      .from("document_versions")
      .select("id")
      .eq("document_id", fixture.tenantA.documentId);
    expect(response.status).toBe(404);
    expect(versionsOfA).toHaveLength(1);
  });

  it("points a duplicate upload at the document that already holds the file", async () => {
    const fileText = `duplicate check ${fixture.tenantB.userId}`;
    const upload = () =>
      request(buildRealApp())
        .post("/documents")
        .set("Authorization", `Bearer ${fixture.tenantB.accessToken}`)
        .attach("file", Buffer.from(fileText), "duplicate.txt");
    const first = await upload();
    onTestFinished(async () => {
      await fixture.admin.storage
        .from("documents")
        .remove([`${fixture.tenantB.userId}/${first.body.documentId}/v1.txt`]);
    });
    const second = await upload();
    expect(first.status).toBe(202);
    expect(second.status).toBe(409);
    expect(second.body).toMatchObject({
      code: "DUPLICATE_DOCUMENT",
      existingDocumentId: first.body.documentId,
    });
  });

  it("answers 404 when user B posts a question to user A's chat, and B cannot read A's messages", async () => {
    const { data: chat, error } = await fixture.tenantA.db
      .from("chats")
      .insert({ title: "Isolation chat" })
      .select("id")
      .single();
    expect(error).toBeNull();
    const chatId = chat?.id as string;

    const intruderResponse = await request(buildRealApp())
      .post(`/chats/${chatId}/messages`)
      .set("Authorization", `Bearer ${fixture.tenantB.accessToken}`)
      .send({ question: "What is the refund window?" });
    expect(intruderResponse.status).toBe(404);
    expect(intruderResponse.body.code).toBe("CHAT_NOT_FOUND");

    const { data: intruderMessages } = await fixture.tenantB.db
      .from("messages")
      .select("id")
      .eq("chat_id", chatId);
    expect(intruderMessages).toEqual([]);
  });

  it("counts each user's questions against their own daily limit only", async () => {
    const readUsed = async (accessToken: string) => {
      const response = await request(buildRealApp())
        .get("/usage")
        .set("Authorization", `Bearer ${accessToken}`);
      expect(response.status).toBe(200);
      return response.body.questionsUsed as number;
    };
    const intruderBefore = await readUsed(fixture.tenantB.accessToken);
    const ownerBefore = await readUsed(fixture.tenantA.accessToken);

    const { error } = await fixture.tenantA.db.rpc("consume_user_quota", { p_kind: "question" });
    expect(error).toBeNull();

    expect(await readUsed(fixture.tenantA.accessToken)).toBe(ownerBefore + 1);
    expect(await readUsed(fixture.tenantB.accessToken)).toBe(intruderBefore);
  });

  it("answers 404 when user B deletes user A's document, and A's document is untouched", async () => {
    const intruderResponse = await request(buildRealApp())
      .delete(`/documents/${fixture.tenantA.documentId}`)
      .set("Authorization", `Bearer ${fixture.tenantB.accessToken}`);
    expect(intruderResponse.status).toBe(404);
    expect(intruderResponse.body.code).toBe("DOCUMENT_NOT_FOUND");

    const ownResponse = await request(buildRealApp())
      .get(`/documents/${fixture.tenantA.documentId}`)
      .set("Authorization", `Bearer ${fixture.tenantA.accessToken}`);
    expect(ownResponse.status).toBe(200);
  });

  it("lets the owner manage a chat, and answers 404 to user B for rename, delete and history", async () => {
    const owner = (method: "get" | "post" | "patch" | "delete", path: string) =>
      request(buildRealApp())
        [method](path)
        .set("Authorization", `Bearer ${fixture.tenantA.accessToken}`);
    const intruder = (method: "get" | "patch" | "delete", path: string) =>
      request(buildRealApp())
        [method](path)
        .set("Authorization", `Bearer ${fixture.tenantB.accessToken}`);

    const created = await owner("post", "/chats");
    expect(created.status).toBe(201);
    const chatPath = `/chats/${created.body.id as string}`;

    const renamed = await owner("patch", chatPath).send({ title: "Refund questions" });
    expect(renamed.status).toBe(200);
    expect(renamed.body.title).toBe("Refund questions");

    const ownList = await owner("get", "/chats");
    expect(ownList.body.chats.map((chat: { id: string }) => chat.id)).toContain(created.body.id);

    expect((await intruder("patch", chatPath).send({ title: "Hijacked" })).status).toBe(404);
    expect((await intruder("delete", chatPath)).status).toBe(404);
    const intruderHistory = await intruder("get", `${chatPath}/messages`);
    expect(intruderHistory.status).toBe(404);
    expect(intruderHistory.body.code).toBe("CHAT_NOT_FOUND");
    const intruderList = await intruder("get", "/chats");
    expect(intruderList.body.chats.map((chat: { id: string }) => chat.id)).not.toContain(
      created.body.id,
    );

    expect((await owner("get", `${chatPath}/messages`)).body.messages).toEqual([]);
    expect((await owner("delete", chatPath)).status).toBe(204);
    expect((await owner("get", `${chatPath}/messages`)).status).toBe(404);
  });

  it("answers 404 for a malformed chat id and 400 for an empty rename", async () => {
    const malformed = await request(buildRealApp())
      .get("/chats/not-a-uuid/messages")
      .set("Authorization", `Bearer ${fixture.tenantA.accessToken}`);
    expect(malformed.status).toBe(404);

    const created = await request(buildRealApp())
      .post("/chats")
      .set("Authorization", `Bearer ${fixture.tenantA.accessToken}`);
    const emptyRename = await request(buildRealApp())
      .patch(`/chats/${created.body.id as string}`)
      .set("Authorization", `Bearer ${fixture.tenantA.accessToken}`)
      .send({ title: "   " });
    expect(emptyRename.status).toBe(400);
  });

  it("gives a short-lived file link only to the owner; user B gets 404 for user A's file", async () => {
    const intruderResponse = await request(buildRealApp())
      .get(`/documents/${fixture.tenantA.documentId}/file-url`)
      .set("Authorization", `Bearer ${fixture.tenantB.accessToken}`);
    expect(intruderResponse.status).toBe(404);
    expect(intruderResponse.body.code).toBe("DOCUMENT_NOT_FOUND");

    const ownResponse = await request(buildRealApp())
      .get(`/documents/${fixture.tenantA.documentId}/file-url`)
      .set("Authorization", `Bearer ${fixture.tenantA.accessToken}`);
    expect(ownResponse.status).toBe(200);
    expect(ownResponse.body.expiresInSeconds).toBe(60);
    expect(ownResponse.body.url).toMatch(/token=/);
  });

  function disposableTenant(label: string) {
    if (!isolationEnvironment || !registry) throw new Error("isolation environment missing");
    return createTenant(isolationEnvironment, registry, label);
  }

  it("deletes a document with a receipt that finds nothing left, and redacts the answer that cited it", async () => {
    const tenant = await disposableTenant("doc-receipt");
    const { data: chat, error: chatError } = await fixture.admin
      .from("chats")
      .insert({ user_id: tenant.userId })
      .select("id")
      .single();
    if (chatError || !chat) throw new Error(`could not seed a chat: ${chatError?.message}`);
    await fixture.admin.from("messages").insert({
      chat_id: chat.id,
      user_id: tenant.userId,
      role: "assistant",
      content: "A quote taken from the document.",
      answer: { state: "answered" },
      cited_document_ids: [tenant.documentId],
    });

    const response = await request(buildRealApp())
      .delete(`/documents/${tenant.documentId}`)
      .set("Authorization", `Bearer ${tenant.accessToken}`);
    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({
      documentId: tenant.documentId,
      remainingReferenceCount: 0,
      attempts: 1,
    });
    expect(response.body.removedFileCount).toBeGreaterThan(0);

    const { data: message } = await fixture.admin
      .from("messages")
      .select("content, answer, cited_document_ids")
      .eq("chat_id", chat.id)
      .single();
    expect(message).toEqual({
      content: "This answer cited a document that was deleted, so it was removed.",
      answer: null,
      cited_document_ids: [],
    });
  });

  it("answers 404 when a document that was already deleted is deleted again", async () => {
    const tenant = await disposableTenant("doc-twice");
    const app = buildRealApp();
    const auth = `Bearer ${tenant.accessToken}`;
    await request(app).delete(`/documents/${tenant.documentId}`).set("Authorization", auth);
    const again = await request(app)
      .delete(`/documents/${tenant.documentId}`)
      .set("Authorization", auth);
    expect(again.status).toBe(404);
    expect(again.body.code).toBe("DOCUMENT_NOT_FOUND");
  });

  it("deletes an account with its documents and chats, and leaves other users' documents alone", async () => {
    const doomed = await disposableTenant("account-delete");
    const response = await request(buildRealApp())
      .delete("/account")
      .set("Authorization", `Bearer ${doomed.accessToken}`);
    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({
      removedDocumentCount: 1,
      remainingReferenceCount: 0,
      attempts: 1,
    });

    const { error: lookupError } = await fixture.admin.auth.admin.getUserById(doomed.userId);
    expect(lookupError?.status).toBe(404);
    const survivor = await request(buildRealApp())
      .get(`/documents/${fixture.tenantA.documentId}`)
      .set("Authorization", `Bearer ${fixture.tenantA.accessToken}`);
    expect(survivor.status).toBe(200);
  });

  it("deletes an account that has no documents", async () => {
    const empty = await disposableTenant("account-empty");
    await fixture.admin.from("documents").delete().eq("id", empty.documentId);
    const response = await request(buildRealApp())
      .delete("/account")
      .set("Authorization", `Bearer ${empty.accessToken}`);
    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({ removedDocumentCount: 0, remainingReferenceCount: 0 });
  });

  it("removes files in the user's folder that no version row points to, and counts them", async () => {
    const doomed = await disposableTenant("account-stray");
    const strayPath = `${doomed.userId}/stray-without-version.txt`;
    await fixture.admin.storage
      .from("documents")
      .upload(strayPath, "left behind", { contentType: "text/plain" });

    const response = await request(buildRealApp())
      .delete("/account")
      .set("Authorization", `Bearer ${doomed.accessToken}`);
    expect(response.status).toBe(200);
    expect(response.body.removedFileCount).toBeGreaterThanOrEqual(2);
    expect(response.body.remainingReferenceCount).toBe(0);

    const { data: left } = await fixture.admin.storage.from("documents").list(doomed.userId);
    expect(left ?? []).toEqual([]);
  });

  /** Seeds one searchable version directly, with the signature the indexing worker would store. */
  async function seedVersion(
    userId: string,
    documentId: string,
    versionNumber: number,
    text: string,
    isActive: boolean,
  ): Promise<string> {
    const versionId = randomUUID();
    const { error: versionError } = await fixture.admin.from("document_versions").insert({
      id: versionId,
      document_id: documentId,
      user_id: userId,
      version_number: versionNumber,
      storage_path: `${userId}/${documentId}/v${versionNumber}-${versionId}.txt`,
      sha256: "0".repeat(64),
      mime_type: "text/plain",
      byte_size: text.length,
      status: "ready",
      is_active: isActive,
      minhash_signature: computeMinHashSignature(text),
    });
    if (versionError) throw new Error(`could not seed version: ${versionError.message}`);
    const { error: chunkError } = await fixture.admin.from("chunks").insert({
      version_id: versionId,
      document_id: documentId,
      user_id: userId,
      chunk_index: 0,
      kind: "text",
      heading_path: "Refunds",
      content: text,
      page_start: 1,
      page_end: 1,
      embedding: buildUniformTestEmbedding(),
    });
    if (chunkError) throw new Error(`could not seed chunk: ${chunkError.message}`);
    return versionId;
  }

  async function seedDocument(userId: string, title: string, createdAt: string): Promise<string> {
    const documentId = randomUUID();
    const { error } = await fixture.admin
      .from("documents")
      .insert({ id: documentId, user_id: userId, title, created_at: createdAt });
    if (error) throw new Error(`could not seed document: ${error.message}`);
    return documentId;
  }

  const REFUND_V1 =
    "Refunds are paid within thirty days of the return request. Shipping fees are not refunded. " +
    "Refunds go back to the original payment method and never take longer than two weeks.";
  const REFUND_V2 = REFUND_V1.replace("thirty days", "forty five days");

  it("suggests an older policy as the previous version until the user keeps both", async () => {
    const owner = await disposableTenant("version-keep");
    const auth = `Bearer ${owner.accessToken}`;
    const app = buildRealApp();
    const older = await seedDocument(owner.userId, "Refund Policy v1.txt", "2026-01-01T00:00:00Z");
    await seedVersion(owner.userId, older, 1, REFUND_V1, true);
    const newer = await seedDocument(owner.userId, "Refund Policy v2.txt", "2026-02-01T00:00:00Z");
    await seedVersion(owner.userId, newer, 1, REFUND_V2, true);

    const listed = await request(app).get("/documents").set("Authorization", auth);
    const newerSummary = listed.body.documents.find((doc: { id: string }) => doc.id === newer);
    expect(newerSummary.likelyPreviousDocument).toEqual({
      documentId: older,
      title: "Refund Policy v1.txt",
    });

    const keep = await request(app)
      .post(`/documents/${newer}/keep-separate`)
      .set("Authorization", auth)
      .send({ previousDocumentId: older });
    expect(keep.status).toBe(204);
    const afterKeep = await request(app).get("/documents").set("Authorization", auth);
    const kept = afterKeep.body.documents.find((doc: { id: string }) => doc.id === newer);
    expect(kept.likelyPreviousDocument).toBeNull();
  });

  it("replacing the previous version stops it being searchable and links the two documents", async () => {
    const owner = await disposableTenant("version-replace");
    const auth = `Bearer ${owner.accessToken}`;
    const app = buildRealApp();
    const older = await seedDocument(owner.userId, "Refund Policy v1.txt", "2026-01-01T00:00:00Z");
    await seedVersion(owner.userId, older, 1, REFUND_V1, true);
    const newer = await seedDocument(owner.userId, "Refund Policy v2.txt", "2026-02-01T00:00:00Z");
    await seedVersion(owner.userId, newer, 1, REFUND_V2, true);

    const replace = await request(app)
      .post(`/documents/${newer}/replace-previous`)
      .set("Authorization", auth)
      .send({ previousDocumentId: older });
    expect(replace.status).toBe(204);

    const listed = await request(app).get("/documents").set("Authorization", auth);
    const olderSummary = listed.body.documents.find((doc: { id: string }) => doc.id === older);
    const newerSummary = listed.body.documents.find((doc: { id: string }) => doc.id === newer);
    expect(olderSummary.activeVersion).toBeNull();
    expect(newerSummary.replacedDocument).toEqual({
      documentId: older,
      title: "Refund Policy v1.txt",
    });
    expect(newerSummary.likelyPreviousDocument).toBeNull();
  });

  it("refuses to replace with a newer document, or from a document that is no longer searchable", async () => {
    const owner = await disposableTenant("version-replace-guard");
    const auth = `Bearer ${owner.accessToken}`;
    const app = buildRealApp();
    const older = await seedDocument(owner.userId, "Refund Policy v1.txt", "2026-01-01T00:00:00Z");
    await seedVersion(owner.userId, older, 1, REFUND_V1, true);
    const newer = await seedDocument(owner.userId, "Refund Policy v2.txt", "2026-02-01T00:00:00Z");
    await seedVersion(owner.userId, newer, 1, REFUND_V2, true);

    const newerReplacesOlder = await request(app)
      .post(`/documents/${older}/replace-previous`)
      .set("Authorization", auth)
      .send({ previousDocumentId: newer });
    expect(newerReplacesOlder.status).toBe(409);
    expect(newerReplacesOlder.body.code).toBe("DOCUMENT_NOT_REPLACEABLE");

    await request(app)
      .post(`/documents/${newer}/replace-previous`)
      .set("Authorization", auth)
      .send({ previousDocumentId: older })
      .expect(204);
    const replacedAgain = await request(app)
      .post(`/documents/${newer}/replace-previous`)
      .set("Authorization", auth)
      .send({ previousDocumentId: older });
    expect(replacedAgain.status).toBe(409);
    expect(replacedAgain.body.code).toBe("DOCUMENT_NOT_REPLACEABLE");
  });

  it("refuses a new version of a document that a newer one replaced, so it cannot become searchable again", async () => {
    const owner = await disposableTenant("version-reupload");
    const auth = `Bearer ${owner.accessToken}`;
    const app = buildRealApp();
    const older = await seedDocument(owner.userId, "Refund Policy v1.txt", "2026-01-01T00:00:00Z");
    await seedVersion(owner.userId, older, 1, REFUND_V1, true);
    const newer = await seedDocument(owner.userId, "Refund Policy v2.txt", "2026-02-01T00:00:00Z");
    await seedVersion(owner.userId, newer, 1, REFUND_V2, true);
    await request(app)
      .post(`/documents/${newer}/replace-previous`)
      .set("Authorization", auth)
      .send({ previousDocumentId: older })
      .expect(204);

    const response = await request(app)
      .post("/documents")
      .set("Authorization", auth)
      .field("replaceDocumentId", older)
      .attach("file", Buffer.from("a new refund policy"), "refund-policy.txt");
    expect(response.status).toBe(409);
    expect(response.body.code).toBe("DOCUMENT_NOT_REPLACEABLE");
  });

  it("answers 404 when user B reads changes or decides on user A's document", async () => {
    const app = buildRealApp();
    const intruder = `Bearer ${fixture.tenantB.accessToken}`;
    const changes = await request(app)
      .get(`/documents/${fixture.tenantA.documentId}/changes`)
      .set("Authorization", intruder);
    expect(changes.status).toBe(404);

    const decision = await request(app)
      .post(`/documents/${fixture.tenantA.documentId}/replace-previous`)
      .set("Authorization", intruder)
      .send({ previousDocumentId: fixture.tenantB.documentId });
    expect(decision.status).toBe(404);
    expect(decision.body.code).toBe("DOCUMENT_NOT_FOUND");

    const crossed = await request(app)
      .post(`/documents/${fixture.tenantB.documentId}/keep-separate`)
      .set("Authorization", intruder)
      .send({ previousDocumentId: fixture.tenantA.documentId });
    expect(crossed.status).toBe(404);
  });

  it("reports the section that changed between two versions of one document", async () => {
    const owner = await disposableTenant("version-changes");
    const documentId = await seedDocument(owner.userId, "Handbook.txt", "2026-01-01T00:00:00Z");
    await seedVersion(owner.userId, documentId, 1, "Paid within thirty days.", false);
    await seedVersion(owner.userId, documentId, 2, "Paid within forty five days.", true);

    const response = await request(buildRealApp())
      .get(`/documents/${documentId}/changes`)
      .set("Authorization", `Bearer ${owner.accessToken}`);
    expect(response.status).toBe(200);
    expect(response.body.changes).toEqual({
      previousVersionNumber: 1,
      addedSections: [],
      removedSections: [],
      changedSections: ["Refunds"],
    });
  });
});
