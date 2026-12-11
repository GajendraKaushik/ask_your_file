import type { UsageQuota } from "@cwyd/shared";
import type { SupabaseClient } from "@supabase/supabase-js";
import { toAppErrorFromDatabase } from "../documents/documents.repository.js";

type QuotaKind = "question" | "upload";

/** Counts one question or upload against today's limit. Raises QUOTA_EXCEEDED once the limit is reached. */
export async function consumeUserQuota(db: SupabaseClient, kind: QuotaKind): Promise<void> {
  const { error } = await db.rpc("consume_user_quota", { p_kind: kind });
  if (error) throw toAppErrorFromDatabase(error);
}

export async function getUserQuota(db: SupabaseClient): Promise<UsageQuota> {
  const { data, error } = await db.rpc("get_user_quota");
  if (error) throw toAppErrorFromDatabase(error);
  const [row] = data as {
    questions_used: number;
    questions_limit: number;
    uploads_used: number;
    uploads_limit: number;
    resets_at: string;
  }[];
  if (!row) throw new Error("get_user_quota returned no row");
  return {
    questionsUsed: row.questions_used,
    questionsLimit: row.questions_limit,
    uploadsUsed: row.uploads_used,
    uploadsLimit: row.uploads_limit,
    resetsAt: new Date(row.resets_at).toISOString(),
  };
}
