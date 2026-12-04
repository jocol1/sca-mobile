import type { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";
import { isUpcomingBirthdayThisMonth } from "./birthdayMonth.ts";
import { asDirectoryRow, DIRECTORY_LIST_SELECT, DIRECTORY_VIEW, type ScaDirectoryRow } from "./directoryRepo.ts";
import { fromSca, rpcSca } from "./untyped.ts";

export type ScaDashboardStats = {
  total: number;
  new_7d: number;
  follow_ups_due: number;
  duplicates_pending: number;
  birthdays_today: number;
  by_source: unknown[];
  by_source_kind: unknown[];
};

export async function getDashboardStats(client: SupabaseClient): Promise<ScaDashboardStats> {
  const { data, error } = await rpcSca(client, "sca_dashboard_stats", {});
  if (error) throw new Error(error.message);
  const raw = (data ?? {}) as Partial<ScaDashboardStats>;
  return {
    total: Number(raw.total ?? 0),
    new_7d: Number(raw.new_7d ?? 0),
    follow_ups_due: Number(raw.follow_ups_due ?? 0),
    duplicates_pending: Number(raw.duplicates_pending ?? 0),
    birthdays_today: Number(raw.birthdays_today ?? 0),
    by_source: Array.isArray(raw.by_source) ? raw.by_source : [],
    by_source_kind: Array.isArray(raw.by_source_kind) ? raw.by_source_kind : [],
  };
}

export async function getStaleContacts(client: SupabaseClient, days = 90): Promise<ScaDirectoryRow[]> {
  const { data, error } = await rpcSca(client, "sca_stale_contacts", { p_days: days });
  if (error) throw new Error(error.message);
  return (Array.isArray(data) ? data : []).map(asDirectoryRow).filter((row): row is ScaDirectoryRow => row != null);
}

export async function listBirthdaysThisMonth(client: SupabaseClient): Promise<ScaDirectoryRow[]> {
  const listed = await fromSca(client, DIRECTORY_VIEW)
    .select(DIRECTORY_LIST_SELECT)
    .not("birthday", "is", null)
    .is("archived_at", null)
    .limit(800);
  if (listed.error) throw new Error(listed.error.message);
  const now = new Date();
  return (Array.isArray(listed.data) ? listed.data : [])
    .map(asDirectoryRow)
    .filter((row): row is ScaDirectoryRow => Boolean(row && isUpcomingBirthdayThisMonth(row.birthday, now)))
    .sort((a, b) => (a.birthday ?? "").slice(5, 10).localeCompare((b.birthday ?? "").slice(5, 10)))
    .slice(0, 80);
}
