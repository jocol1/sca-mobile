import type { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";
import { SCA_CONTACT_SOURCES, SCA_VISIBILITIES, type ScaContactSource, type ScaVisibility } from "../../_shared/sca/vendor/scaStages.ts";
import { isBirthdayToday, isUpcomingBirthdayThisMonth } from "./birthdayMonth.ts";
import { directoryCompanyOrFilter } from "./directoryCompanyFilter.ts";
import { followUpInMonthWindow, isFollowUpToday } from "./dueState.ts";
import { embedQuery, matchContactKeys } from "./embedQuery.ts";
import { getContactGroup } from "./groupRepo.ts";
import { aiQueryFromRules, applySmartRulesToQuery, structuredSmartRules } from "./smartGroupRules.ts";
import { parseScaSourceOrigin, rowMatchesSourceOrigin } from "./sourceOrigin.ts";
import { fromSca, rpcSca } from "./untyped.ts";
import { ageYearsOn, localYmd, monthEndYmd, parseLocalYmd } from "./ymd.ts";

export const SCA_DIRECTORY_MAX_LIMIT = 1000;
export const SCA_DIRECTORY_SORT_FIELDS = ["full_name", "updated_at", "company", "is_important"] as const;
export type ScaDirectorySortField = (typeof SCA_DIRECTORY_SORT_FIELDS)[number];

export type ScaDirectoryFilters = {
  search?: string;
  tag?: string;
  company?: string;
  matchCompanyMembership?: boolean;
  department?: string;
  source?: ScaContactSource;
  sourceOrigin?: string;
  visibility?: ScaVisibility;
  hasEmail?: boolean;
  isImportant?: boolean;
  groupId?: string;
  city?: string;
  sector?: string;
  gender?: string;
  nationality?: string;
  area?: string;
  hasSocial?: "zalo" | "linkedin" | "facebook" | "whatsapp" | "telegram" | "website";
  hasPhone?: boolean;
  includeArchived?: boolean;
  statuses?: string[];
  limit?: number;
  offset?: number;
  sortBy?: ScaDirectorySortField;
  sortDir?: "asc" | "desc";
  updatedSince?: string;
  birthdayScope?: "today" | "month";
  followUpScope?: "today" | "month";
  scopeDate?: string;
  stale?: boolean;
  countExact?: boolean;
};

export type ScaDirectoryListResult = { rows: ScaDirectoryRow[]; total: number; limit: number; offset: number };

export type ScaDirectoryRow = {
  source: ScaContactSource;
  source_ref: string;
  owner_id: string | null;
  full_name: string;
  nickname: string | null;
  job_title: string | null;
  company: string | null;
  industry: string | null;
  expertise: string | null;
  phone: string | null;
  phone_landline: string | null;
  email: string | null;
  address: string | null;
  city: string | null;
  region: string | null;
  country: string | null;
  nationality: string | null;
  gender: string | null;
  birthday: string | null;
  avatar_url: string | null;
  department: string | null;
  status: string | null;
  tags: string[] | null;
  notes: string | null;
  ai_summary: string | null;
  updated_at: string | null;
  visibility: ScaVisibility | null;
  website: string | null;
  zalo: string | null;
  whatsapp: string | null;
  linkedin: string | null;
  facebook: string | null;
  telegram: string | null;
  sectors: string[];
  is_important: boolean;
  archived_at: string | null;
  group_ids: string[];
  group_names: string[];
  hr_lifecycle: string | null;
  source_kind: string | null;
  source_detail: string | null;
};

const HR_STATUS: Record<string, string> = {
  active: "Đang làm việc",
  inactive: "Nghỉ việc",
  terminated: "Thôi việc",
  pending: "Chưa kích hoạt",
  on_leave: "Nghỉ phép",
  blocked: "Bị chặn",
  restricted: "Hạn chế",
};

function labelScaHrStatus(status: string): string {
  return HR_STATUS[status] ?? status;
}

function asStringArray(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter((v): v is string => typeof v === "string");
}

function asText(raw: unknown): string | null {
  return typeof raw === "string" ? raw : null;
}

export function asDirectoryRow(raw: unknown): ScaDirectoryRow | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.source !== "string" || typeof r.source_ref !== "string") return null;
  if (!(SCA_CONTACT_SOURCES as readonly string[]).includes(r.source)) return null;
  const visibility =
    typeof r.visibility === "string" && (SCA_VISIBILITIES as readonly string[]).includes(r.visibility)
      ? (r.visibility as ScaVisibility)
      : null;
  return {
    source: r.source as ScaContactSource,
    source_ref: r.source_ref,
    owner_id: typeof r.owner_id === "string" ? r.owner_id : null,
    full_name: typeof r.full_name === "string" ? r.full_name : "",
    nickname: asText(r.nickname),
    job_title: asText(r.job_title),
    company: asText(r.company),
    industry: asText(r.industry),
    expertise: asText(r.expertise),
    phone: asText(r.phone),
    phone_landline: asText(r.phone_landline),
    email: asText(r.email),
    address: asText(r.address),
    city: asText(r.city),
    region: asText(r.region),
    country: asText(r.country),
    nationality: asText(r.nationality),
    gender: asText(r.gender),
    birthday: asText(r.birthday),
    avatar_url: asText(r.avatar_url),
    department: asText(r.department),
    status: asText(r.status),
    tags: Array.isArray(r.tags) ? r.tags.filter((t): t is string => typeof t === "string") : null,
    notes: asText(r.notes),
    ai_summary: asText(r.ai_summary),
    updated_at: asText(r.updated_at),
    visibility,
    website: asText(r.website),
    zalo: asText(r.zalo),
    whatsapp: asText(r.whatsapp),
    linkedin: asText(r.linkedin),
    facebook: asText(r.facebook),
    telegram: asText(r.telegram),
    sectors: asStringArray(r.sectors),
    is_important: r.is_important === true,
    archived_at: asText(r.archived_at),
    group_ids: asStringArray(r.group_ids),
    group_names: asStringArray(r.group_names),
    hr_lifecycle: asText(r.hr_lifecycle),
    source_kind: asText(r.source_kind),
    source_detail: asText(r.source_detail),
  };
}

/** List payload omits `ai_summary` (detail drawer refetches the full row). */
export const DIRECTORY_LIST_SELECT =
  "source,source_ref,owner_id,full_name,nickname,job_title,company,industry,expertise,phone,phone_landline,email,address,city,region,country,nationality,gender,birthday,avatar_url,department,status,tags,notes,updated_at,visibility,website,zalo,whatsapp,linkedin,facebook,telegram,sectors,is_important,archived_at,group_ids,group_names,source_kind,source_detail";

export const DIRECTORY_ROW_SELECT = `${DIRECTORY_LIST_SELECT},ai_summary,hr_lifecycle`;

export const DIRECTORY_VIEW = "sca_directory";
/** Mobile has no HR/pending arm, so the detail read uses sca_directory (P4.2). */
export const DIRECTORY_FULL_VIEW = "sca_directory";

function paginateRows(
  rows: ScaDirectoryRow[],
  offset: number,
  limit: number,
): ScaDirectoryListResult {
  return { rows: rows.slice(offset, offset + limit), total: rows.length, limit, offset };
}

export function applySourceOriginFilter<Q extends { eq: (column: string, value: string) => Q; or: (filters: string) => Q }>(
  query: Q,
  params: Pick<ScaDirectoryFilters, "source" | "sourceOrigin">,
): Q {
  const origin = parseScaSourceOrigin(params.sourceOrigin) ?? parseScaSourceOrigin(params.source);
  if (!origin) return query;
  let next = query.eq("source", origin.source);
  if (!origin.sourceKind) return next;
  if (origin.sourceKind === "manual") {
    return next.or("source_kind.is.null,source_kind.not.in.(google,import,scan_card)");
  }
  next = next.eq("source_kind", origin.sourceKind);
  if (origin.sourceDetail) return next.eq("source_detail", origin.sourceDetail);
  if (origin.sourceKind === "google" || origin.sourceKind === "import") {
    return next.or('source_detail.is.null,source_detail.eq.""');
  }
  return next;
}

function matchesSearch(row: ScaDirectoryRow, q: string): boolean {
  if (!q) return true;
  const hay = `${row.full_name} ${row.nickname ?? ""} ${row.email ?? ""} ${row.company ?? ""} ${row.phone ?? ""}`.toLowerCase();
  return hay.includes(q.toLowerCase());
}

async function listBirthdayScope(
  client: SupabaseClient,
  params: ScaDirectoryFilters,
  q: string,
  offset: number,
  limit: number,
): Promise<ScaDirectoryListResult> {
  const listed = await fromSca(client, DIRECTORY_VIEW)
    .select(DIRECTORY_LIST_SELECT)
    .not("birthday", "is", null)
    .is("archived_at", null)
    .limit(800);
  if (listed.error) throw new Error(listed.error.message);
  const now = parseLocalYmd(params.scopeDate) ?? new Date();
  const rows = (Array.isArray(listed.data) ? listed.data : [])
    .map(asDirectoryRow)
    .filter((row): row is ScaDirectoryRow => {
      if (!row || !matchesSearch(row, q) || !rowMatchesSourceOrigin(row, params)) return false;
      return params.birthdayScope === "today"
        ? isBirthdayToday(row.birthday, now)
        : isUpcomingBirthdayThisMonth(row.birthday, now);
    })
    .sort((a, b) => (a.birthday ?? "").slice(5, 10).localeCompare((b.birthday ?? "").slice(5, 10)));
  return paginateRows(rows, offset, limit);
}

async function listFollowUpScope(
  client: SupabaseClient,
  params: ScaDirectoryFilters,
  q: string,
  offset: number,
  limit: number,
): Promise<ScaDirectoryListResult> {
  const now = parseLocalYmd(params.scopeDate) ?? new Date();
  const day = localYmd(now);
  const listed = await fromSca(client, "sca_follow_ups")
    .select("source,source_ref,due_at,status")
    .eq("status", "pending")
    .gte("due_at", day)
    .lte("due_at", params.followUpScope === "today" ? day : monthEndYmd(now))
    .order("due_at", { ascending: true })
    .limit(80);
  if (listed.error) throw new Error(listed.error.message);
  type FollowUpListRow = { source: string; source_ref: string; due_at: string; status: string };
  const followUps = (Array.isArray(listed.data) ? listed.data : []) as FollowUpListRow[];
  const keys = followUps.filter((item) => {
    const due = typeof item.due_at === "string" ? item.due_at : "";
    const status = typeof item.status === "string" ? item.status : "pending";
    return params.followUpScope === "today" ? isFollowUpToday(due, status, now) : followUpInMonthWindow(due, status, now);
  });
  const refs = [...new Set(keys.map((item) => String(item.source_ref)))];
  if (!refs.length) return paginateRows([], offset, limit);
  const dir = await fromSca(client, DIRECTORY_VIEW)
    .select(DIRECTORY_LIST_SELECT)
    .is("archived_at", null)
    .in("source_ref", refs);
  if (dir.error) throw new Error(dir.error.message);
  const byKey = new Map(
    (Array.isArray(dir.data) ? dir.data : [])
      .map(asDirectoryRow)
      .filter((row): row is ScaDirectoryRow => row != null)
      .map((row) => [`${row.source}:${row.source_ref}`, row]),
  );
  const rows = keys
    .map((item) => byKey.get(`${item.source}:${item.source_ref}`))
    .filter((row): row is ScaDirectoryRow => Boolean(row && matchesSearch(row, q) && rowMatchesSourceOrigin(row, params)));
  return paginateRows(rows, offset, limit);
}

async function listStaleScope(
  client: SupabaseClient,
  q: string,
  offset: number,
  limit: number,
): Promise<ScaDirectoryListResult> {
  const { data, error } = await rpcSca(client, "sca_stale_contacts", { p_days: 90 });
  if (error) throw new Error(error.message);
  const rows = (Array.isArray(data) ? data : [])
    .map(asDirectoryRow)
    .filter((row): row is ScaDirectoryRow => Boolean(row && matchesSearch(row, q)));
  return paginateRows(rows, offset, limit);
}

export async function listDirectory(
  client: SupabaseClient,
  params: ScaDirectoryFilters = {},
  admin?: SupabaseClient,
): Promise<ScaDirectoryListResult> {
  const limit = Math.min(Math.max(params.limit ?? 40, 1), SCA_DIRECTORY_MAX_LIMIT);
  const offset = Math.max(params.offset ?? 0, 0);
  const q = sanitizeDirectorySearch(params.search ?? "");

  const sortBy =
    params.sortBy && (SCA_DIRECTORY_SORT_FIELDS as readonly string[]).includes(params.sortBy)
      ? params.sortBy
      : "full_name";
  const ascending = (params.sortDir ?? (sortBy === "updated_at" || sortBy === "is_important" ? "desc" : "asc")) === "asc";

  if (params.birthdayScope) return listBirthdayScope(client, params, q, offset, limit);
  if (params.followUpScope) return listFollowUpScope(client, params, q, offset, limit);
  if (params.stale) return listStaleScope(client, q, offset, limit);

  let query = fromSca(client, DIRECTORY_VIEW)
    .select(DIRECTORY_LIST_SELECT, params.countExact === false ? undefined : { count: "exact" })
    .order(sortBy, { ascending })
    .range(offset, offset + limit - 1);

  if (params.includeArchived) {
    query = query.not("archived_at", "is", null);
  } else {
    query = query.is("archived_at", null);
  }

  if (q) {
    const like = `%${q}%`;
    query = query.or(
      [
        `full_name.ilike.${like}`,
        `nickname.ilike.${like}`,
        `email.ilike.${like}`,
        `company.ilike.${like}`,
        `job_title.ilike.${like}`,
        `phone.ilike.${like}`,
        `phone_landline.ilike.${like}`,
        `department.ilike.${like}`,
        `city.ilike.${like}`,
        `zalo.ilike.${like}`,
      ].join(","),
    );
  }
  if (params.tag) query = query.contains("tags", [params.tag]);
  if (params.company) {
    const companyOr = params.matchCompanyMembership
      ? directoryCompanyOrFilter(params.company)
      : null;
    if (companyOr) query = query.or(companyOr);
    else query = query.eq("company", params.company);
  }
  if (params.department) query = query.eq("department", params.department);
  query = applySourceOriginFilter(query, params);
  if (params.visibility) query = query.eq("visibility", params.visibility);
  if (params.hasEmail === true) query = query.not("email", "is", null).neq("email", "");
  if (params.hasEmail === false) query = query.or('email.is.null,email.eq.""');
  if (params.hasPhone === true) query = query.not("phone", "is", null).neq("phone", "");
  if (params.hasPhone === false) query = query.or('phone.is.null,phone.eq.""');
  if (params.isImportant === true) query = query.eq("is_important", true);
  if (params.city) query = query.eq("city", params.city);
  if (params.gender) query = query.eq("gender", params.gender);
  if (params.nationality) query = query.eq("nationality", params.nationality);
  if (params.area) {
    const area = params.area.replace(/[",()]/g, " ").trim();
    if (area) query = query.or(`region.eq."${area}",city.eq."${area}"`);
  }
  if (params.hasSocial === "zalo") query = query.not("zalo", "is", null).neq("zalo", "");
  if (params.hasSocial === "linkedin") query = query.not("linkedin", "is", null).neq("linkedin", "");
  if (params.hasSocial === "facebook") query = query.not("facebook", "is", null).neq("facebook", "");
  if (params.hasSocial === "whatsapp") query = query.not("whatsapp", "is", null).neq("whatsapp", "");
  if (params.hasSocial === "telegram") query = query.not("telegram", "is", null).neq("telegram", "");
  if (params.hasSocial === "website") query = query.not("website", "is", null).neq("website", "");
  if (params.sector) {
    const sector = params.sector.replace(/[",()]/g, " ").trim();
    if (sector) query = query.or(`sectors.cs.{"${sector}"},industry.eq."${sector}"`);
  }
  if (params.groupId) {
    const group = await getContactGroup(client, params.groupId).catch(() => null);
    if (group?.kind === "smart") {
      const structured = structuredSmartRules(group.rules);
      const semantic = aiQueryFromRules(group.rules);
      if (structured.length) query = applySmartRulesToQuery(query, structured);
      if (semantic) {
        const embedding = admin ? await embedQuery(admin, semantic) : null;
        const keys = embedding ? await matchContactKeys(client, embedding) : [];
        if (keys.length === 0) query = query.eq("source_ref", "__no_smart_match__");
        else query = query.in("source_ref", keys.slice(0, 200));
      } else if (structured.length === 0) {
        query = query.eq("source_ref", "__no_smart_match__");
      }
    } else {
      query = query.contains("group_ids", [params.groupId]);
    }
  }
  if (params.statuses?.length) query = query.in("status", params.statuses);
  if (params.updatedSince) query = query.gte("updated_at", params.updatedSince);

  const { data, error, count } = await query;
  if (error) throw new Error(error.message);
  const rows = (Array.isArray(data) ? data : []).map(asDirectoryRow).filter((r): r is ScaDirectoryRow => r != null);
  return { rows, total: count ?? rows.length, limit, offset };
}

export async function getDirectoryRow(
  client: SupabaseClient,
  source: ScaContactSource,
  sourceRef: string,
): Promise<ScaDirectoryRow | null> {
  const { data, error } = await fromSca(client, DIRECTORY_FULL_VIEW)
    .select(DIRECTORY_ROW_SELECT)
    .eq("source", source)
    .eq("source_ref", sourceRef)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return asDirectoryRow(data);
}

export function sanitizeDirectorySearch(raw: string): string {
  return raw.trim().replace(/[%*,()]/g, " ").trim();
}

/** PostgREST `or=` filter for several people in one directory round-trip. */
export function directoryNamesOrFilter(names: string[]): string | null {
  const parts: string[] = [];
  const seen = new Set<string>();
  for (const name of names.slice(0, 5)) {
    const q = sanitizeDirectorySearch(name);
    if (q.length < 2) continue;
    const key = q.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    const like = `%${q}%`;
    parts.push(`full_name.ilike.${like}`, `nickname.ilike.${like}`);
  }
  return parts.length ? parts.join(",") : null;
}

export async function listDirectoryByNames(
  client: SupabaseClient,
  names: string[],
): Promise<ScaDirectoryRow[]> {
  const orFilter = directoryNamesOrFilter(names);
  if (!orFilter) return [];
  const { data, error } = await fromSca(client, DIRECTORY_VIEW)
    .select(DIRECTORY_LIST_SELECT)
    .is("archived_at", null)
    .or(orFilter)
    .order("full_name", { ascending: true })
    .limit(24);
  if (error) throw new Error(error.message);
  return (Array.isArray(data) ? data : []).map(asDirectoryRow).filter((r): r is ScaDirectoryRow => r != null);
}

export function directoryRowToChatContext(row: ScaDirectoryRow): string {
  return [
    row.full_name,
    row.job_title,
    row.company,
    row.department,
    row.email,
    row.phone,
    row.city,
    (row.tags ?? []).join(" "),
    row.hr_lifecycle || (row.status ? labelScaHrStatus(row.status) : null),
  ]
    .filter((v) => v && String(v).trim())
    .join(" · ");
}

export function directoryRowToText(row: ScaDirectoryRow): string {
  const age = row.birthday ? ageYearsOn(row.birthday) : null;
  const birthdayText = row.birthday
    ? age != null
      ? `sinh ${row.birthday} · ${age} tuổi`
      : `sinh ${row.birthday}`
    : null;
  return [
    row.full_name,
    row.nickname,
    row.job_title,
    row.company,
    row.department,
    row.industry,
    row.expertise,
    row.email,
    row.phone,
    row.phone_landline,
    row.address,
    row.city,
    row.region,
    row.country,
    row.nationality,
    row.gender,
    birthdayText,
    row.website,
    row.zalo,
    row.linkedin,
    row.facebook,
    row.whatsapp,
    row.telegram,
    (row.sectors ?? []).join(" "),
    row.group_names.join(" "),
    row.hr_lifecycle || (row.status ? labelScaHrStatus(row.status) : null),
    row.notes,
    row.ai_summary,
    (row.tags ?? []).join(" "),
  ]
    .filter((v) => v && String(v).trim())
    .join(" · ");
}
