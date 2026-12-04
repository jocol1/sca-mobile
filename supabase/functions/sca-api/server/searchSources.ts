import type { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";
import { listDirectory } from "./directoryRepo.ts";
import { rpcSca } from "./untyped.ts";
import { countTermHits, pickMatches, type ScaSourceHit } from "../../_shared/sca/core/search.ts";

const FALLBACK_ROWS = 300;

function toHit(row: Record<string, unknown>): ScaSourceHit | null {
  if (typeof row.source !== "string" || typeof row.source_ref !== "string") return null;
  const text = (key: string) => (typeof row[key] === "string" && row[key] ? (row[key] as string) : null);
  return {
    source: row.source,
    source_ref: row.source_ref,
    full_name: text("full_name") ?? row.source_ref,
    nickname: text("nickname"),
    job_title: text("job_title"),
    company: text("company"),
    city: text("city"),
  };
}

function isMissingFunction(error: { code?: string } | null): boolean {
  return error?.code === "PGRST202" || error?.code === "42883";
}

/**
 * Quick search in Contact Sources (sca_directory) with the user's own access (RLS).
 * Uses sca_directory_quick_search (accent-insensitive in SQL); before that migration is pushed,
 * narrows with the plain directory search and applies the same accent rule here.
 */
export async function searchSources(
  client: SupabaseClient,
  rawTerms: string[],
): Promise<{ hits: ScaSourceHit[]; exact: boolean }> {
  const terms = rawTerms.map((term) => term.replace(/[%_\\]/g, "")).filter(Boolean).slice(0, 6);
  if (terms.length === 0) return { hits: [], exact: false };

  const { data, error } = await rpcSca(client, "sca_directory_quick_search", { p_terms: terms, p_limit: 40 });
  if (!error) {
    const rows = Array.isArray(data) ? (data as Record<string, unknown>[]) : [];
    const scored = rows
      .map((row) => ({ item: toHit(row), hits: Number(row.hits) || 0 }))
      .filter((row): row is { item: ScaSourceHit; hits: number } => row.item !== null);
    const { items, exact } = pickMatches(scored, terms.length);
    return { hits: items, exact };
  }
  if (!isMissingFunction(error)) throw new Error("Không tìm được trong Nguồn liên hệ.");

  // Plain ilike keeps accents, so narrow by an accented word when there is one.
  const narrow = [...terms].sort((left, right) => Number(/[^\x00-\x7f]/.test(right)) - Number(/[^\x00-\x7f]/.test(left)) || right.length - left.length)[0];
  const listed = await listDirectory(client, { search: narrow, limit: FALLBACK_ROWS, countExact: false });
  const scored = listed.rows.map((row) => ({
    item: toHit(row as unknown as Record<string, unknown>),
    hits: countTermHits(
      [row.full_name, row.nickname, row.job_title, row.company, row.department, row.industry, row.expertise, row.city, row.region, row.notes, ...(row.tags ?? [])]
        .filter(Boolean)
        .join("\n"),
      terms,
    ),
  }));
  const { items, exact } = pickMatches(
    scored.filter((row): row is { item: ScaSourceHit; hits: number } => row.item !== null),
    terms.length,
  );
  return { hits: items, exact };
}
