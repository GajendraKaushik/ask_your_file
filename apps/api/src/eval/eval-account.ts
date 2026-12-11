import { randomUUID } from "node:crypto";
import type { EvalEnvironment } from "./eval-environment.js";

export interface EvalAccount {
  userId: string;
  accessToken: string;
}

/** Creates a throwaway user on the local stack and signs in, so the run never touches a real account. */
export async function createEvalAccount(config: EvalEnvironment): Promise<EvalAccount> {
  const email = `eval-${randomUUID()}@example.test`;
  const password = randomUUID();
  const created = await fetch(`${config.supabaseUrl}/auth/v1/admin/users`, {
    method: "POST",
    headers: adminHeaders(config),
    body: JSON.stringify({ email, password, email_confirm: true }),
  });
  if (!created.ok) throw new Error(`could not create the evaluation user (${created.status})`);
  const { id } = (await created.json()) as { id: string };
  const signedIn = await fetch(`${config.supabaseUrl}/auth/v1/token?grant_type=password`, {
    method: "POST",
    headers: { apikey: config.supabasePublishableKey, "content-type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  if (!signedIn.ok) throw new Error(`could not sign in the evaluation user (${signedIn.status})`);
  const { access_token } = (await signedIn.json()) as { access_token: string };
  return { userId: id, accessToken: access_token };
}

/** Removes the evaluation user through the application's own account deletion. */
export async function deleteEvalAccount(
  config: EvalEnvironment,
  account: EvalAccount,
): Promise<void> {
  const response = await fetch(`${config.apiUrl}/account`, {
    method: "DELETE",
    headers: { Authorization: `Bearer ${account.accessToken}` },
  });
  if (!response.ok) throw new Error(`could not delete the evaluation user (${response.status})`);
}

function adminHeaders(config: EvalEnvironment): Record<string, string> {
  return {
    apikey: config.supabaseSecretKey,
    Authorization: `Bearer ${config.supabaseSecretKey}`,
    "content-type": "application/json",
  };
}
