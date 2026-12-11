import { randomUUID } from "node:crypto";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { STATELESS_CLIENT_OPTIONS as CLIENT_OPTIONS } from "../../core/supabase/stateless-client-options.js";

const EMBEDDING_DIMENSIONS = 384;

/** A valid embedding in pgvector text form; identical vectors make every passage a candidate. */
export function buildUniformTestEmbedding(): string {
  return JSON.stringify(Array.from({ length: EMBEDDING_DIMENSIONS }, () => 0.01));
}

interface IsolationEnvironment {
  supabaseUrl: string;
  supabasePublishableKey: string;
  supabaseSecretKey: string;
}

/** The isolation suite runs only against a disposable test project, never production. */
export function readIsolationEnvironment(): IsolationEnvironment | null {
  const supabaseUrl = process.env.TEST_SUPABASE_URL;
  const supabasePublishableKey = process.env.TEST_SUPABASE_PUBLISHABLE_KEY;
  const supabaseSecretKey = process.env.TEST_SUPABASE_SECRET_KEY;
  if (!supabaseUrl || !supabasePublishableKey || !supabaseSecretKey) return null;
  return { supabaseUrl, supabasePublishableKey, supabaseSecretKey };
}

/**
 * Remembers every user and file the moment it is created, so `removeAll` can clean up after a
 * partial setup failure or a setup timeout. Create it outside `beforeAll`.
 */
interface TestResourceRegistry {
  admin: SupabaseClient;
  userIds: string[];
  storagePaths: string[];
  removeAll: () => Promise<void>;
}

export function createTestResourceRegistry(
  environment: IsolationEnvironment,
): TestResourceRegistry {
  const admin = createClient(
    environment.supabaseUrl,
    environment.supabaseSecretKey,
    CLIENT_OPTIONS,
  );
  const registry: TestResourceRegistry = {
    admin,
    userIds: [],
    storagePaths: [],
    removeAll: async () => {
      const failures: unknown[] = [];
      if (registry.storagePaths.length > 0) {
        const { error } = await admin.storage.from("documents").remove(registry.storagePaths);
        if (error) failures.push(error);
      }
      for (const userId of registry.userIds) {
        const { error } = await admin.auth.admin.deleteUser(userId);
        // A test may already have deleted the account; that is the outcome it wanted, not a leak.
        if (error && error.status !== 404) failures.push(error);
      }
      if (failures.length > 0) throw new AggregateError(failures, "isolation cleanup failed");
    },
  };
  return registry;
}

interface TestTenant {
  userId: string;
  accessToken: string;
  /** Talks to Postgres and Storage as this user, exactly like the API's user-scoped client. */
  db: SupabaseClient;
  documentId: string;
  storagePath: string;
  secretPhrase: string;
}

export interface TwoTenantFixture {
  tenantA: TestTenant;
  tenantB: TestTenant;
  /** Service-role client for checking outcomes behind RLS; never used to perform an attack. */
  admin: SupabaseClient;
}

async function signIn(environment: IsolationEnvironment, email: string, password: string) {
  const client = createClient(
    environment.supabaseUrl,
    environment.supabasePublishableKey,
    CLIENT_OPTIONS,
  );
  const { data: signInResult, error } = await client.auth.signInWithPassword({ email, password });
  if (error || !signInResult.session) throw new Error(`test sign-in failed: ${error?.message}`);
  return signInResult.session.access_token;
}

/** Seeds one ready, searchable document (row, version, chunk, file) owned by the given user. */
async function seedSearchableDocument(
  registry: TestResourceRegistry,
  userId: string,
  secretPhrase: string,
) {
  const { admin } = registry;
  const documentId = randomUUID();
  const versionId = randomUUID();
  const storagePath = `${userId}/${documentId}/v1.txt`;
  const steps = [
    () => admin.from("documents").insert({ id: documentId, user_id: userId, title: "Isolation" }),
    () =>
      admin.from("document_versions").insert({
        id: versionId,
        document_id: documentId,
        user_id: userId,
        version_number: 1,
        storage_path: storagePath,
        sha256: "0".repeat(64),
        mime_type: "text/plain",
        byte_size: secretPhrase.length,
        status: "ready",
        is_active: true,
      }),
    () =>
      admin.from("chunks").insert({
        version_id: versionId,
        document_id: documentId,
        user_id: userId,
        chunk_index: 0,
        kind: "text",
        content: secretPhrase,
        page_start: 1,
        page_end: 1,
        embedding: buildUniformTestEmbedding(),
      }),
    () => {
      registry.storagePaths.push(storagePath);
      return admin.storage
        .from("documents")
        .upload(storagePath, secretPhrase, { contentType: "text/plain" });
    },
  ];
  for (const step of steps) {
    const { error } = await step();
    if (error) throw new Error(`could not seed isolation document: ${error.message}`);
  }
  return { documentId, storagePath };
}

export async function createTenant(
  environment: IsolationEnvironment,
  registry: TestResourceRegistry,
  label: string,
): Promise<TestTenant> {
  const email = `isolation-${label}-${randomUUID()}@example.test`;
  const password = `Test-${randomUUID()}`;
  const { data: created, error } = await registry.admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
  });
  if (error || !created.user) {
    throw new Error(`could not create test user ${label}: ${error?.message}`);
  }
  const userId = created.user.id;
  registry.userIds.push(userId);

  const accessToken = await signIn(environment, email, password);
  const secretPhrase = `confidential-${label}-${randomUUID()}`;
  const { documentId, storagePath } = await seedSearchableDocument(registry, userId, secretPhrase);
  const db = createClient(environment.supabaseUrl, environment.supabasePublishableKey, {
    ...CLIENT_OPTIONS,
    global: { headers: { Authorization: `Bearer ${accessToken}` } },
  });
  return { userId, accessToken, db, documentId, storagePath, secretPhrase };
}

/** Creates two real users with one document each; everything is tracked in `registry`. */
export async function createTwoTenantFixture(
  environment: IsolationEnvironment,
  registry: TestResourceRegistry,
): Promise<TwoTenantFixture> {
  const tenantA = await createTenant(environment, registry, "a");
  const tenantB = await createTenant(environment, registry, "b");
  return { tenantA, tenantB, admin: registry.admin };
}
