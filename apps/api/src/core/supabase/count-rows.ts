import { AppError } from "../errors/app-error.js";
import type { SupabaseClient } from "@supabase/supabase-js";

/** Exact counts, so a leftover row is never hidden by a page limit. */
export async function countRowsWhere(
  db: SupabaseClient,
  table: string,
  column: string,
  values: string[],
): Promise<number> {
  if (values.length === 0) return 0;
  const { count, error } = await db
    .from(table)
    .select("*", { count: "exact", head: true })
    .in(column, values);
  if (error)
    throw new AppError("INTERNAL_ERROR", { internalDetail: `count ${table}: ${error.message}` });
  return count ?? 0;
}
