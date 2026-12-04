import type { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";
import { SCA_CONTACT_SOURCES, type ScaContactSource } from "../../_shared/sca/vendor/scaStages.ts";
import {
  aiQueryFromRules,
  applySmartRulesToQuery,
  parseGroupKind,
  parseGroupPreset,
  parseSmartGroupRules,
  SCA_GROUP_PRESET_SPECS,
  SCA_HIDDEN_GROUP_PRESETS,
  structuredSmartRules,
  type ScaGroupKind,
  type ScaGroupPreset,
  type ScaSmartGroupRule,
} from "./smartGroupRules.ts";
import { fromSca } from "./untyped.ts";

export type ScaContactGroup = {
  id: string;
  name: string;
  color: string | null;
  sort_order: number;
  kind: ScaGroupKind;
  preset: ScaGroupPreset | null;
  rules: ScaSmartGroupRule[];
  member_count?: number;
};

async function countSmartGroupMembers(client: SupabaseClient, group: ScaContactGroup, _viewerId?: string): Promise<number> {
  const structured = structuredSmartRules(group.rules);
  if (aiQueryFromRules(group.rules) || structured.length === 0) return 0;
  let query = fromSca(client, "sca_directory").select("source", { count: "exact", head: true }).is("archived_at", null);
  query = applySmartRulesToQuery(query, structured);
  const { count, error } = await query;
  if (error) return 0;
  return count ?? 0;
}

export type ScaGroupMemberRef = { source: ScaContactSource; sourceRef: string };

function parseMemberSource(raw: unknown): ScaContactSource | null {
  return typeof raw === "string" && (SCA_CONTACT_SOURCES as readonly string[]).includes(raw)
    ? (raw as ScaContactSource)
    : null;
}

function asGroup(raw: unknown): ScaContactGroup | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.id !== "string" || typeof r.name !== "string") return null;
  return {
    id: r.id,
    name: r.name,
    color: typeof r.color === "string" ? r.color : null,
    sort_order: typeof r.sort_order === "number" ? r.sort_order : 0,
    kind: parseGroupKind(r.kind),
    preset: parseGroupPreset(r.preset),
    rules: parseSmartGroupRules(r.rules),
  };
}

const GROUP_SELECT = "id, name, color, sort_order, kind, preset, rules";

export async function listContactGroups(client: SupabaseClient, ownerId: string): Promise<ScaContactGroup[]> {
  try {
    await ensurePresetGroups(client, ownerId);
  } catch {
    /* kind/preset columns missing until migration is applied */
  }
  const full = await fromSca(client, "sca_contact_groups")
    .select(GROUP_SELECT)
    .order("sort_order", { ascending: true })
    .order("name", { ascending: true });
  if (!full.error) {
    const items = (Array.isArray(full.data) ? full.data : [])
      .map(asGroup)
      .filter(
        (g): g is ScaContactGroup =>
          g != null && (!g.preset || !SCA_HIDDEN_GROUP_PRESETS.has(g.preset)),
      );
    return attachSmartCounts(client, items, ownerId);
  }
  const legacy = await fromSca(client, "sca_contact_groups")
    .select("id, name, color, sort_order")
    .order("sort_order", { ascending: true })
    .order("name", { ascending: true });
  if (legacy.error) throw new Error(full.error.message);
  return (Array.isArray(legacy.data) ? legacy.data : []).map(asGroup).filter((g): g is ScaContactGroup => Boolean(g));
}

async function attachSmartCounts(
  client: SupabaseClient,
  items: ScaContactGroup[],
  ownerId: string,
): Promise<ScaContactGroup[]> {
  const smarts = items.filter((g) => g.kind === "smart");
  if (!smarts.length) return items;
  const counts = await Promise.all(smarts.map((g) => countSmartGroupMembers(client, g, ownerId)));
  const byId = new Map(smarts.map((g, i) => [g.id, counts[i] ?? 0]));
  return items.map((g) => (g.kind === "smart" ? { ...g, member_count: byId.get(g.id) ?? 0 } : g));
}

export async function getContactGroup(client: SupabaseClient, id: string): Promise<ScaContactGroup | null> {
  const { data, error } = await fromSca(client, "sca_contact_groups").select(GROUP_SELECT).eq("id", id).maybeSingle();
  if (error) throw new Error(error.message);
  return asGroup(data);
}

export async function ensurePresetGroups(client: SupabaseClient, ownerId: string): Promise<void> {
  const { data, error } = await fromSca(client, "sca_contact_groups").select(GROUP_SELECT).eq("owner_id", ownerId);
  if (error) throw new Error(error.message);
  const rows = (Array.isArray(data) ? data : []).map(asGroup).filter((g): g is ScaContactGroup => Boolean(g));
  const dumpIds = rows.filter((g) => g.preset && SCA_HIDDEN_GROUP_PRESETS.has(g.preset)).map((g) => g.id);
  if (dumpIds.length) {
    await fromSca(client, "sca_contact_groups").delete().eq("owner_id", ownerId).in("id", dumpIds);
  }
  const byName = new Map(
    rows.filter((g) => !g.preset || !SCA_HIDDEN_GROUP_PRESETS.has(g.preset)).map((g) => [g.name.trim().toLowerCase(), g]),
  );

  for (const spec of SCA_GROUP_PRESET_SPECS) {
    const existing = rows.find((g) => g.preset === spec.preset);
    if (existing) {
      if (existing.kind !== spec.kind) {
        await fromSca(client, "sca_contact_groups")
          .update({ kind: spec.kind, rules: spec.rules } as never)
          .eq("id", existing.id)
          .eq("owner_id", ownerId);
      }
      continue;
    }
    const clash = byName.get(spec.name.toLowerCase());
    if (clash) {
      await fromSca(client, "sca_contact_groups")
        .update({
          preset: spec.preset,
          kind: spec.kind,
          rules: spec.rules,
          color: clash.color ?? spec.color,
        } as never)
        .eq("id", clash.id)
        .eq("owner_id", ownerId);
      continue;
    }
    const inserted = await fromSca(client, "sca_contact_groups")
      .insert({
        owner_id: ownerId,
        name: spec.name,
        color: spec.color,
        kind: spec.kind,
        preset: spec.preset,
        rules: spec.rules,
        sort_order: SCA_GROUP_PRESET_SPECS.findIndex((s) => s.preset === spec.preset),
      } as never)
      .select("id")
      .maybeSingle();
    if (inserted.error && !inserted.error.message.toLowerCase().includes("duplicate")) {
      throw new Error(inserted.error.message);
    }
  }
}

export async function createContactGroup(
  client: SupabaseClient,
  ownerId: string,
  input: {
    name: string;
    color?: string | null;
    kind?: ScaGroupKind;
    preset?: ScaGroupPreset | null;
    rules?: ScaSmartGroupRule[] | unknown;
  },
): Promise<ScaContactGroup> {
  const name = input.name.trim();
  if (!name) throw new Error("Thiếu tên nhóm");
  const kind = input.kind === "smart" ? "smart" : "manual";
  const rules = kind === "smart" ? parseSmartGroupRules(input.rules ?? []) : [];
  if (kind === "smart" && rules.length === 0) throw new Error("Nhóm thông minh cần điều kiện từ mô tả");
  const { data, error } = await fromSca(client, "sca_contact_groups")
    .insert({
      owner_id: ownerId,
      name,
      color: input.color ?? null,
      kind,
      preset: input.preset ?? null,
      rules,
    } as never)
    .select(GROUP_SELECT)
    .single();
  if (error) throw new Error(error.message);
  const group = asGroup(data);
  if (!group) throw new Error("Không tạo được nhóm");
  return group;
}

export async function updateContactGroup(
  client: SupabaseClient,
  ownerId: string,
  id: string,
  patch: { name?: string; color?: string | null; kind?: ScaGroupKind; rules?: ScaSmartGroupRule[] },
): Promise<void> {
  const payload: Record<string, unknown> = {};
  if (patch.name !== undefined) {
    const name = patch.name.trim();
    if (!name) throw new Error("Thiếu tên nhóm");
    payload.name = name;
  }
  if (patch.color !== undefined) payload.color = patch.color;
  if (patch.kind !== undefined) payload.kind = patch.kind === "smart" ? "smart" : "manual";
  if (patch.rules !== undefined) payload.rules = parseSmartGroupRules(patch.rules);
  if (Object.keys(payload).length === 0) return;
  const { error } = await fromSca(client, "sca_contact_groups")
    .update(payload as never)
    .eq("id", id)
    .eq("owner_id", ownerId);
  if (error) throw new Error(error.message);
}

export async function deleteContactGroup(client: SupabaseClient, ownerId: string, id: string): Promise<void> {
  const existing = await getContactGroup(client, id);
  if (existing?.preset) throw new Error("Không xoá được nhóm mặc định");
  const { error } = await fromSca(client, "sca_contact_groups").delete().eq("id", id).eq("owner_id", ownerId);
  if (error) throw new Error(error.message);
}

export async function replaceContactGroups(
  client: SupabaseClient,
  ownerId: string,
  contactId: string,
  groupIds: string[],
): Promise<void> {
  const unique = [...new Set(groupIds.map((id) => id.trim()).filter(Boolean))];
  let manualIds = unique;
  if (unique.length) {
    const { data, error } = await fromSca(client, "sca_contact_groups")
      .select("id, kind")
      .eq("owner_id", ownerId)
      .in("id", unique);
    if (error) throw new Error(error.message);
    const owned = (Array.isArray(data) ? data : []) as Array<{ id: string; kind?: string }>;
    if (owned.length !== unique.length) throw new Error("Nhóm không hợp lệ");
    manualIds = owned.filter((row) => row.kind !== "smart").map((row) => row.id);
  }
  const { error: delError } = await fromSca(client, "sca_contact_group_members").delete().eq("contact_id", contactId);
  if (delError) throw new Error(delError.message);
  if (manualIds.length === 0) return;
  const withDir = manualIds.map((group_id) => ({
    group_id,
    contact_id: contactId,
    source: "external" as const,
    source_ref: contactId,
  }));
  const inserted = await fromSca(client, "sca_contact_group_members").insert(withDir as never);
  if (!inserted.error) return;
  const legacy = await fromSca(client, "sca_contact_group_members").insert(
    manualIds.map((group_id) => ({ group_id, contact_id: contactId })) as never,
  );
  if (legacy.error) throw new Error(inserted.error.message);
}

export async function addGroupMembers(
  client: SupabaseClient,
  ownerId: string,
  groupId: string,
  members: ScaGroupMemberRef[],
): Promise<number> {
  const { data, error } = await fromSca(client, "sca_contact_groups")
    .select("id, kind")
    .eq("id", groupId)
    .eq("owner_id", ownerId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) throw new Error("Nhóm không hợp lệ");
  if (parseGroupKind((data as { kind?: unknown }).kind) === "smart") {
    throw new Error("Nhóm thông minh tự gom theo điểm chung, không thêm tay.");
  }
  const unique = new Map<string, ScaGroupMemberRef>();
  for (const item of members) {
    const source = parseMemberSource(item.source);
    const sourceRef = typeof item.sourceRef === "string" ? item.sourceRef.trim() : "";
    if (!source || !sourceRef) continue;
    unique.set(`${source}:${sourceRef}`, { source, sourceRef });
  }
  const refs = [...unique.values()];
  if (refs.length === 0) return 0;
  const withDir = refs.map((item) => ({
    group_id: groupId,
    source: item.source,
    source_ref: item.sourceRef,
    contact_id: item.source === "external" ? item.sourceRef : null,
  }));
  const inserted = await fromSca(client, "sca_contact_group_members").upsert(withDir as never, {
    onConflict: "group_id,source,source_ref",
    ignoreDuplicates: true,
  });
  if (!inserted.error) return refs.length;
  const legacy = refs
    .filter((item) => item.source === "external")
    .map((item) => ({ group_id: groupId, contact_id: item.sourceRef }));
  if (legacy.length === 0) throw new Error(inserted.error.message);
  const retry = await fromSca(client, "sca_contact_group_members").upsert(legacy as never, {
    onConflict: "group_id,contact_id",
    ignoreDuplicates: true,
  });
  if (retry.error) throw new Error(inserted.error.message);
  return legacy.length;
}
