import type { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";
import { SCA_CONTACT_SOURCES, SCA_FOLLOW_UP_STATUSES, type ScaContactSource, type ScaFollowUpStatus } from "../../../_shared/sca/vendor/scaStages.ts";
import { getDirectoryRow } from "../directoryRepo.ts";
import { findDuplicates, listDuplicates } from "../duplicateRepo.ts";
import { listContactGroups } from "../groupRepo.ts";
import { listFollowUps } from "../followUpRepo.ts";
import { listRelations } from "../relationRepo.ts";
import type { ScaReadToolName } from "../../../_shared/sca/core/agent/toolDefs.ts";
import { findSmartDuplicatePairs } from "../../../_shared/sca/core/duplicates.ts";
import { splitSourceKey } from "../../../_shared/sca/core/fromDirectory.ts";
import { dossierHeadline, dossierMeta } from "../../../_shared/sca/core/person.ts";
import { searchDossiers, searchTerms, sourceHitKey, type ScaSourceHit } from "../../../_shared/sca/core/search.ts";
import type { ScaDossier } from "../../../_shared/sca/types.ts";
import { listScaDossiers } from "../dossierRepo.ts";
import { answerOpportunity } from "../findOpportunity.ts";
import { searchSources } from "../searchSources.ts";
import { findCommonGround, pickStrongest } from "../../../_shared/sca/core/commonGround.ts";
import { inferCommonInsights } from "../inferCommonInsights.ts";
import { listUserNotes } from "../userNotes.ts";
import type { CommonInsight } from "../../../_shared/sca/core/commonInsights.ts";

const LIST_MAX = 8;

/** What one agent turn has looked at: cards for the chat, names for the confirm cards. */
export type AgentContext = {
  admin: SupabaseClient;
  client: SupabaseClient;
  userId: string;
  dossiers: () => Promise<ScaDossier[]>;
  seenSmart: Map<string, ScaDossier>;
  seenSources: Map<string, ScaSourceHit>;
  reasons: Record<string, string>;
  /** Cards the user asked to see (show_people); nothing is shown otherwise. */
  shownSmart: Map<string, ScaDossier>;
  shownSources: Map<string, ScaSourceHit>;
};

export function createAgentContext(admin: SupabaseClient, client: SupabaseClient, userId: string): AgentContext {
  let cached: Promise<ScaDossier[]> | null = null;
  return {
    admin,
    client,
    userId,
    dossiers: () => (cached ??= listScaDossiers(client, userId)),
    seenSmart: new Map(),
    seenSources: new Map(),
    reasons: {},
    shownSmart: new Map(),
    shownSources: new Map(),
  };
}

/** Cards under the answer, only for people this turn already looked up (or any Smart person by id). */
async function showPeople(ctx: AgentContext, args: Record<string, unknown>) {
  const ids = Array.isArray(args.dossier_ids) ? args.dossier_ids.map(String) : [];
  const dossiers = await ctx.dossiers();
  for (const id of ids) {
    const dossier = ctx.seenSmart.get(id) ?? dossiers.find((item) => item.id === id);
    if (dossier) ctx.shownSmart.set(dossier.id, dossier);
  }
  const refs = Array.isArray(args.sources) ? args.sources : [];
  for (const raw of refs) {
    const ref = raw as { source?: unknown; source_ref?: unknown };
    const hit = ctx.seenSources.get(`${String(ref.source)}:${String(ref.source_ref)}`);
    if (hit) ctx.shownSources.set(sourceHitKey(hit), hit);
  }
  return { ok: true, shown: ctx.shownSmart.size + ctx.shownSources.size };
}

function smartCard(dossier: ScaDossier) {
  const meta = dossierMeta(dossier);
  return {
    dossier_id: dossier.id,
    name: dossierHeadline(dossier),
    ...(meta.phone ? { phone: meta.phone } : {}),
    ...(meta.title ? { title: meta.title } : {}),
    ...(meta.company ? { company: meta.company } : {}),
    ...(meta.sector ? { sector: meta.sector } : {}),
    ...(dossier.isFavorite ? { favorite: true } : {}),
  };
}

function sourceCard(hit: ScaSourceHit) {
  return {
    source: hit.source,
    source_ref: hit.source_ref,
    name: hit.full_name,
    ...(hit.nickname ? { nickname: hit.nickname } : {}),
    ...(hit.job_title ? { title: hit.job_title } : {}),
    ...(hit.company ? { company: hit.company } : {}),
    ...(hit.city ? { city: hit.city } : {}),
  };
}

const text = (value: unknown) => (typeof value === "string" ? value.trim() : "");
const isSource = (value: unknown): value is ScaContactSource => (SCA_CONTACT_SOURCES as readonly string[]).includes(String(value));

async function searchPeople(ctx: AgentContext, args: Record<string, unknown>) {
  const query = text(args.query);
  if (!query) return { error: "Thiếu từ khoá query." };
  const place = args.place === "smart" || args.place === "source" ? args.place : "both";
  const out: Record<string, unknown> = {};
  if (place !== "source") {
    const found = searchDossiers(await ctx.dossiers(), query);
    const items = found.dossiers.slice(0, LIST_MAX);
    for (const dossier of items) ctx.seenSmart.set(dossier.id, dossier);
    out.smart = { exact: found.exact, people: items.map(smartCard) };
  }
  if (place !== "smart") {
    const found = await searchSources(ctx.client, searchTerms(query));
    const hits = found.hits.slice(0, LIST_MAX);
    for (const hit of hits) ctx.seenSources.set(sourceHitKey(hit), hit);
    out.source = { exact: found.exact, people: hits.map(sourceCard) };
  }
  return out;
}

async function relationCards(ctx: AgentContext, source: ScaContactSource, sourceRef: string) {
  const rows = await listRelations(ctx.client, source, sourceRef);
  return rows.slice(0, LIST_MAX).map((row) => {
    const other =
      row.from_source === source && row.from_ref === sourceRef
        ? { source: row.to_source, source_ref: row.to_ref }
        : { source: row.from_source, source_ref: row.from_ref };
    return {
      id: row.id,
      type: row.relation_type,
      with: other,
      ...(row.event_context ? { context: row.event_context } : {}),
    };
  });
}

async function getProfile(ctx: AgentContext, args: Record<string, unknown>) {
  const id = text(args.dossier_id);
  if (id) {
    const dossier = (await ctx.dossiers()).find((item) => item.id === id);
    if (!dossier) return { error: "Không có hồ sơ Smart với dossier_id này. Hãy search_people trước." };
    ctx.seenSmart.set(dossier.id, dossier);
    const split = dossier.sourceKey ? splitSourceKey(dossier.sourceKey) : null;
    const source = split && isSource(split.source) ? split.source : null;
    return {
      ...smartCard(dossier),
      fields: dossier.fields.filter((field) => field.value.trim()).map((field) => ({ key: field.key, value: field.value, kind: field.kind })),
      ...(source && split ? { relations: await relationCards(ctx, source, split.source_ref) } : {}),
    };
  }
  if (!isSource(args.source) || !text(args.source_ref)) return { error: "Cần dossier_id, hoặc source + source_ref." };
  const row = await getDirectoryRow(ctx.client, args.source, text(args.source_ref));
  if (!row) return { error: "Không tìm thấy liên hệ này." };
  const keep = ["full_name", "nickname", "job_title", "company", "department", "phone", "email", "address", "city", "zalo", "tags", "notes", "visibility", "status"] as const;
  return {
    source: row.source,
    source_ref: row.source_ref,
    ...Object.fromEntries(keep.filter((key) => row[key] != null && row[key] !== "").map((key) => [key, row[key]])),
    relations: await relationCards(ctx, args.source, text(args.source_ref)),
  };
}

async function smartDuplicates(ctx: AgentContext) {
  const pairs = findSmartDuplicatePairs(await ctx.dossiers());
  for (const pair of pairs) {
    ctx.seenSmart.set(pair.a.id, pair.a);
    ctx.seenSmart.set(pair.b.id, pair.b);
  }
  return {
    pairs: pairs.map((pair) => ({
      reason: pair.reason,
      a: { ...smartCard(pair.a), field_count: pair.a.fields.length },
      b: { ...smartCard(pair.b), field_count: pair.b.fields.length },
    })),
  };
}

async function sourceDuplicates(ctx: AgentContext) {
  await findDuplicates(ctx.client);
  const rows = (await listDuplicates(ctx.client)).slice(0, 12);
  const side = (source: string, ref: string, row: { full_name?: string; phone?: string | null; company?: string | null } | null | undefined) => ({
    source,
    source_ref: ref,
    name: row?.full_name ?? "?",
    ...(row?.phone ? { phone: row.phone } : {}),
    ...(row?.company ? { company: row.company } : {}),
  });
  return {
    pairs: rows.map((row) => ({ reason: row.reason, a: side(row.a_source, row.a_ref, row.a), b: side(row.b_source, row.b_ref, row.b) })),
  };
}

async function opportunity(ctx: AgentContext, args: Record<string, unknown>) {
  const need = text(args.need);
  if (!need) return { error: "Thiếu nhu cầu (need)." };
  const result = await answerOpportunity(ctx.admin, ctx.userId, await ctx.dossiers(), need, []);
  for (const pick of result.people) {
    ctx.seenSmart.set(pick.dossier.id, pick.dossier);
    ctx.reasons[pick.dossier.id] = pick.reason;
  }
  return { summary: result.reply, people: result.people.map((pick) => ({ ...smartCard(pick.dossier), reason: pick.reason })) };
}

async function followUps(ctx: AgentContext, args: Record<string, unknown>) {
  const status = (SCA_FOLLOW_UP_STATUSES as readonly string[]).includes(String(args.status)) ? (args.status as ScaFollowUpStatus) : undefined;
  const items = (await listFollowUps(ctx.client, { status })).slice(0, 20);
  return {
    follow_ups: items.map((item) => ({ id: item.id, name: item.full_name ?? item.source_ref, due_at: item.due_at, status: item.status, note: item.note })),
  };
}

async function groups(ctx: AgentContext) {
  const items = await listContactGroups(ctx.client, ctx.userId);
  return { groups: items.map((group) => ({ id: group.id, name: group.name, kind: group.kind, members: group.member_count ?? null })) };
}

async function commonGround(ctx: AgentContext, args: Record<string, unknown>) {
  const raw = Array.isArray(args.dossier_ids) ? args.dossier_ids : [];
  const ids = [...new Set(raw.map((id) => text(id)).filter(Boolean))];
  const all = await ctx.dossiers();
  const dossiers = ids.length
    ? ids.map((id) => all.find((item) => item.id === id)).filter((item): item is NonNullable<typeof item> => Boolean(item))
    : all;
  if (dossiers.length < 2) {
    return { error: ids.length ? "Không đủ hồ sơ Smart khớp tên. Hãy search_people lại." : "Cần ít nhất hai người trong Smart." };
  }
  for (const dossier of dossiers) ctx.seenSmart.set(dossier.id, dossier);
  let notes: { id: string; title: string; content: string }[] = [];
  try {
    notes = await listUserNotes(ctx.client, ctx.userId, 40);
  } catch {
    notes = [];
  }
  const found = pickStrongest(findCommonGround(dossiers, notes));
  const byId = new Map(dossiers.map((item) => [item.id, item]));
  const named = (row: CommonInsight) => ({
    who: row.who.map((id) => {
      const item = byId.get(id);
      return item ? dossierHeadline(item) || item.displayName : id;
    }),
    point: row.point,
    why: row.why,
  });
  let similarities: ReturnType<typeof named>[] = [];
  let opportunities: ReturnType<typeof named>[] = [];
  try {
    const insights = await inferCommonInsights(ctx.admin, ctx.userId, dossiers);
    similarities = insights.similarities.map(named);
    opportunities = insights.opportunities.map(named);
  } catch {
    /* exact facts still stand when chat AI is not configured */
  }
  return {
    scanned: dossiers.length,
    people: found.people,
    facts: found.facts.map((row) => ({
      value: row.value,
      fields: row.fields,
      who: row.who.slice(0, 8),
      count: row.who.length,
    })),
    notes: found.notes,
    similarities,
    opportunities,
    empty:
      found.facts.length === 0 &&
      found.notes.length === 0 &&
      similarities.length === 0 &&
      opportunities.length === 0,
  };
}

/** Runs a read tool and returns what the model reads back; errors come back as text so it can recover. */
export async function runReadTool(ctx: AgentContext, name: ScaReadToolName, args: Record<string, unknown>): Promise<string> {
  try {
    const result =
      name === "search_people"
        ? await searchPeople(ctx, args)
        : name === "get_profile"
          ? await getProfile(ctx, args)
          : name === "find_smart_duplicates"
            ? await smartDuplicates(ctx)
            : name === "scan_source_duplicates"
              ? await sourceDuplicates(ctx)
              : name === "find_opportunity"
                ? await opportunity(ctx, args)
                : name === "list_follow_ups"
                  ? await followUps(ctx, args)
                  : name === "find_common"
                    ? await commonGround(ctx, args)
                    : name === "show_people"
                      ? await showPeople(ctx, args)
                      : await groups(ctx);
    return JSON.stringify(result);
  } catch (err) {
    return JSON.stringify({ error: err instanceof Error ? err.message : "Không đọc được dữ liệu." });
  }
}
