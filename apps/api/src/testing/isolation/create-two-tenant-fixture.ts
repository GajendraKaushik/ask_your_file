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

/** The isolation suite runs only against a dedicated test project, never production. */
export function readIsolationEnvironment(): IsolationEnvironment | null {
  const supabaseUrl = process.env.TEST_SUPABASE_URL;
  const supabasePublishableKey = process.env.TEST_SUPABASE_PUBLISHABLE_KEY;
  const supabaseSecretKey = process.env.TEST_SUPABASE_SECRET_KEY;
  if (!supabaseUrl || !supabasePublishableKey || !supabaseSecretKey) return null;
  return { supabaseUrl, supabasePublishableKey, supabaseSecretKey };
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
  removeTenants: () => Promise<void>;
}

async function createConfirmedUser(admin: SupabaseClient, label: string, password: string) {
  const email = `isolation-${label}-${randomUUID()}@example.test`;
  const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true });
  if (error || !data.user) throw new Error(`could not create test user ${label}: ${error?.message}`);
  return { userId: data.user.id, email };
}

async function signIn(environment: IsolationEnvironment, email: string, password: string) {
  const client = createClient(environment.supabaseUrl, environment.supabasePublishableKey, CLIENT_OPTIONS);
  const { data, error } = await client.auth.signInWithPassword({ email, password });
  if (error || !data.session) throw new Error(`could not sign in test user: ${error?.message}`);
  return data.session.access_token;
}

/** Seeds one ready, searchable document (row, version, chunk, file) owned by the given user. */
async function seedSearchableDocument(admin: SupabaseClient, userId: string, secretPhrase: string) {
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
    () => admin.storage.from("documents").upload(storagePath, secretPhrase, { contentType: "text/plain" }),
  ];
  for (const step of steps) {
    const { error } = await step();
    if (error) throw new Error(`could not seed isolation document: ${error.message}`);
  }
  return { documentId, storagePath };
}

async function createTenant(
  environment: IsolationEnvironment,
  admin: SupabaseClient,
  label: string,
): Promise<TestTenant> {
  const password = `Test-${randomUUID()}`;
  const { userId, email } = await createConfirmedUser(admin, label, password);
  const accessToken = await signIn(environment, email, password);
  const secretPhrase = `confidential-${label}-${randomUUID()}`;
  const { documentId, storagePath } = await seedSearchableDocument(admin, userId, secretPhrase);
  const db = createClient(environment.supabaseUrl, environment.supabasePublishableKey, {
    ...CLIENT_OPTIONS,
    global: { headers: { Authorization: `Bearer ${accessToken}` } },
  });
  return { userId, accessToken, db, documentId, storagePath, secretPhrase };
}

/**
 * Creates two real users with one document each. `removeTenants` deletes both users (their rows
 * cascade) and their files, and is safe to call after a partial setup failure.
 */
export async function createTwoTenantFixture(
  environment: IsolationEnvironment,
): Promise<TwoTenantFixture> {
  const admin = createClient(environment.supabaseUrl, environment.supabaseSecretKey, CLIENT_OPTIONS);
  const createdTenants: TestTenant[] = [];

  const removeTenants = async () => {
    for (const tenant of createdTenants) {
      await admin.storage.from("documents").remove([tenant.storagePath]);
      await admin.auth.admin.deleteUser(tenant.userId);
    }
  };

  try {
    createdTenants.push(await createTenant(environment, admin, "a"));
    createdTenants.push(await createTenant(environment, admin, "b"));
  } catch (error) {
    await removeTenants();
    throw error;
  }
  const [tenantA, tenantB] = createdTenants as [TestTenant, TestTenant];
  return { tenantA, tenantB, removeTenants };
}
