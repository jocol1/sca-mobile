import type { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";
import type { ScaContactSource } from "../../_shared/sca/vendor/scaStages.ts";
import { getDirectoryRow, type ScaDirectoryRow } from "./directoryRepo.ts";
import { fromSca, rpcSca } from "./untyped.ts";

export type ScaDuplicateSuggestion = {
  id: string;
  a_source: string;
  a_ref: string;
  b_source: string;
  b_ref: string;
  score: number;
  reason: string;
  status: string;
  a?: ScaDirectoryRow | null;
  b?: ScaDirectoryRow | null;
};

const DUP_SELECT = "id, a_source, a_ref, b_source, b_ref, score, reason, status";

export async function findDuplicates(client: SupabaseClient, limit = 80): Promise<number> {
  const { data, error } = await rpcSca(client, "sca_find_duplicates", { p_limit: limit });
  if (error) throw new Error(error.message);
  return typeof data === "number" ? data : 0;
}

export function isActiveDuplicatePair(row: Pick<ScaDuplicateSuggestion, "a" | "b">): boolean {
  return Boolean(row.a && row.b);
}

async function hydrateDuplicate(
  client: SupabaseClient,
  row: Omit<ScaDuplicateSuggestion, "a" | "b">,
): Promise<ScaDuplicateSuggestion> {
  const [a, b] = await Promise.all([
    getDirectoryRow(client, row.a_source as ScaContactSource, row.a_ref),
    getDirectoryRow(client, row.b_source as ScaContactSource, row.b_ref),
  ]);
  return { ...row, a, b };
}

export async function ignoreDuplicate(client: SupabaseClient, id: string): Promise<void> {
  const { error } = await fromSca(client, "sca_duplicate_suggestions")
    .update({ status: "ignored" } as never)
    .eq("id", id)
    .eq("status", "pending");
  if (error) throw new Error(error.message);
}

export async function dismissDuplicateSuggestionsByIds(client: SupabaseClient, ids: string[]): Promise<void> {
  if (ids.length === 0) return;
  const { error } = await fromSca(client, "sca_duplicate_suggestions")
    .update({ status: "ignored" } as never)
    .in("id", ids)
    .eq("status", "pending");
  if (error) throw new Error(error.message);
}

export async function listDuplicates(client: SupabaseClient): Promise<ScaDuplicateSuggestion[]> {
  const { data, error } = await fromSca(client, "sca_duplicate_suggestions")
    .select(DUP_SELECT)
    .eq("status", "pending")
    .order("score", { ascending: false })
    .limit(50);
  if (error) throw new Error(error.message);
  const rows = (Array.isArray(data) ? data : []) as Omit<ScaDuplicateSuggestion, "a" | "b">[];
  const hydrated = await Promise.all(rows.map((row) => hydrateDuplicate(client, row)));
  const active = hydrated.filter(isActiveDuplicatePair);
  const staleIds = hydrated.filter((row) => !isActiveDuplicatePair(row)).map((row) => row.id);
  if (staleIds.length > 0) await dismissDuplicateSuggestionsByIds(client, staleIds);
  return active;
}
