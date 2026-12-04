import type { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";
import { DIRECTORY_VIEW } from "./directoryRepo.ts";
import { fromSca } from "./untyped.ts";

type ContactRef = { source: string; source_ref: string };

const CHUNK = 100;

/** Names for rows that only store a contact key. Hidden contacts get no name. */
export async function withContactNames<T extends ContactRef>(
  client: SupabaseClient,
  rows: T[],
): Promise<(T & { full_name: string | null })[]> {
  const bySource = new Map<string, Set<string>>();
  for (const row of rows) {
    if (!bySource.has(row.source)) bySource.set(row.source, new Set());
    bySource.get(row.source)!.add(row.source_ref);
  }
  const names = new Map<string, string>();
  for (const [source, refSet] of bySource) {
    const refs = [...refSet];
    for (let i = 0; i < refs.length; i += CHUNK) {
      const { data, error } = await fromSca(client, DIRECTORY_VIEW)
        .select("source, source_ref, full_name")
        .eq("source", source)
        .in("source_ref", refs.slice(i, i + CHUNK));
      if (error) throw new Error(error.message);
      for (const row of (data ?? []) as { source: string; source_ref: string; full_name: string | null }[]) {
        if (row.full_name) names.set(`${row.source}:${row.source_ref}`, row.full_name);
      }
    }
  }
  return rows.map((row) => ({ ...row, full_name: names.get(`${row.source}:${row.source_ref}`) ?? null }));
}
