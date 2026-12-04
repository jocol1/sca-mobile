import { addCalendarYears, localYmd } from "./ymd.ts";

export const SCA_GROUP_KINDS = ["manual", "smart"] as const;
export type ScaGroupKind = (typeof SCA_GROUP_KINDS)[number];

export const SCA_GROUP_PRESETS = ["customer", "partner", "friend", "vip", "industry", "region"] as const;
export type ScaGroupPreset = (typeof SCA_GROUP_PRESETS)[number];

export const SCA_SMART_GROUP_FIELDS = [
  "ai_query",
  "is_important",
  "has_industry",
  "has_region",
  "has_birthday",
  "age",
  "industry",
  "sector",
  "region",
  "city",
  "tag",
  "company",
] as const;
export type ScaSmartGroupField = (typeof SCA_SMART_GROUP_FIELDS)[number];

export const SCA_SMART_GROUP_OPS = ["eq", "contains", "is_true", "lt", "lte", "gt", "gte"] as const;
export type ScaSmartGroupOp = (typeof SCA_SMART_GROUP_OPS)[number];

export type ScaSmartGroupRule = {
  field: ScaSmartGroupField;
  op: ScaSmartGroupOp;
  value?: string;
};

export type ScaGroupPresetSpec = {
  preset: ScaGroupPreset;
  name: string;
  color: string;
  kind: ScaGroupKind;
  rules: ScaSmartGroupRule[];
};

/** Legacy dump buckets — not seeded; industry/region cluster per value in the UI. */
export const SCA_HIDDEN_GROUP_PRESETS = new Set<ScaGroupPreset>(["industry", "region"]);

export const SCA_GROUP_PRESET_SPECS: ScaGroupPresetSpec[] = [
  { preset: "customer", name: "Khách hàng", color: "#2563eb", kind: "manual", rules: [] },
  { preset: "partner", name: "Đối tác", color: "#7c3aed", kind: "manual", rules: [] },
  { preset: "friend", name: "Bạn bè", color: "#db2777", kind: "manual", rules: [] },
  { preset: "vip", name: "VIP", color: "#ca8a04", kind: "manual", rules: [] },
];

const FIELD_SET = new Set<string>(SCA_SMART_GROUP_FIELDS);
const OP_SET = new Set<string>(SCA_SMART_GROUP_OPS);

function ruleValue(raw: unknown): string | undefined {
  if (typeof raw === "number" && Number.isFinite(raw)) return String(Math.trunc(raw));
  if (typeof raw === "string") return raw.trim() || undefined;
  return undefined;
}

export function parseSmartGroupRules(raw: unknown): ScaSmartGroupRule[] {
  if (!Array.isArray(raw)) return [];
  const rules: ScaSmartGroupRule[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const row = item as Record<string, unknown>;
    const field = typeof row.field === "string" ? row.field : "";
    if (!FIELD_SET.has(field)) continue;
    const op = typeof row.op === "string" && OP_SET.has(row.op) ? (row.op as ScaSmartGroupOp) : null;
    if (!op) continue;
    const value = ruleValue(row.value);
    if (field === "ai_query" && !value) continue;
    rules.push({ field: field as ScaSmartGroupField, op, value });
  }
  return rules;
}

export function parseGroupKind(raw: unknown): ScaGroupKind {
  return raw === "smart" ? "smart" : "manual";
}

export function parseGroupPreset(raw: unknown): ScaGroupPreset | null {
  return typeof raw === "string" && (SCA_GROUP_PRESETS as readonly string[]).includes(raw)
    ? (raw as ScaGroupPreset)
    : null;
}

function quoteOr(value: string): string {
  return value.replace(/"/g, "");
}

function parseAge(value?: string): number | null {
  const n = Number.parseInt(value ?? "", 10);
  if (!Number.isFinite(n) || n < 0 || n > 120) return null;
  return n;
}

export type SmartDirectoryConstraint =
  | { kind: "or"; fragment: string }
  | { kind: "not_null"; column: string }
  | { kind: "cmp"; column: "birthday"; op: "gt" | "gte" | "lt" | "lte" | "eq"; value: string };

/** PostgREST `or=` fragments for one rule. Empty = skip (age / ai_query applied elsewhere). */
export function smartRuleOrFilter(rule: ScaSmartGroupRule): string | null {
  if (rule.field === "ai_query") return null;
  if (rule.field === "is_important" && rule.op === "is_true") return "is_important.eq.true";
  if (rule.field === "has_industry" && rule.op === "is_true") {
    return "industry.not.is.null,sectors.neq.{}";
  }
  if (rule.field === "has_region" && rule.op === "is_true") {
    return "region.not.is.null,city.not.is.null";
  }
  if (rule.field === "has_birthday" && rule.op === "is_true") return null;
  if (rule.field === "age") return null;
  const value = quoteOr(rule.value ?? "");
  if (!value) return null;
  if (rule.field === "industry") return `industry.eq."${value}",sectors.cs.{${value}}`;
  if (rule.field === "sector") return `sectors.cs.{${value}}`;
  if (rule.field === "region") return `region.eq."${value}",city.eq."${value}"`;
  if (rule.field === "city") return `city.eq."${value}"`;
  if (rule.field === "company") return `company.eq."${value}"`;
  if (rule.field === "tag") return `tags.cs.{${value}}`;
  return null;
}

export function smartRuleConstraints(rule: ScaSmartGroupRule, now = new Date()): SmartDirectoryConstraint[] {
  if (rule.field === "ai_query") return [];
  if (rule.field === "has_birthday" && rule.op === "is_true") {
    return [{ kind: "not_null", column: "birthday" }];
  }
  if (rule.field === "age") {
    const n = parseAge(rule.value);
    if (n == null) return [];
    const today = localYmd(now);
    const cut = (years: number) => addCalendarYears(today, -years);
    const out: SmartDirectoryConstraint[] = [{ kind: "not_null", column: "birthday" }];
    if (rule.op === "lt") out.push({ kind: "cmp", column: "birthday", op: "gt", value: cut(n) });
    else if (rule.op === "lte") out.push({ kind: "cmp", column: "birthday", op: "gt", value: cut(n + 1) });
    else if (rule.op === "gt") out.push({ kind: "cmp", column: "birthday", op: "lte", value: cut(n + 1) });
    else if (rule.op === "gte") out.push({ kind: "cmp", column: "birthday", op: "lte", value: cut(n) });
    else if (rule.op === "eq") {
      out.push({ kind: "cmp", column: "birthday", op: "lte", value: cut(n) });
      out.push({ kind: "cmp", column: "birthday", op: "gt", value: cut(n + 1) });
    } else return [];
    return out;
  }
  const fragment = smartRuleOrFilter(rule);
  return fragment ? [{ kind: "or", fragment }] : [];
}

export function smartRuleApplies(rule: ScaSmartGroupRule, now = new Date()): boolean {
  if (rule.field === "ai_query") return Boolean(rule.value?.trim());
  return smartRuleConstraints(rule, now).length > 0;
}

export function aiQueryFromRules(rules: ScaSmartGroupRule[]): string | null {
  const value = rules.find((rule) => rule.field === "ai_query")?.value?.trim();
  return value || null;
}

export function structuredSmartRules(rules: ScaSmartGroupRule[], now = new Date()): ScaSmartGroupRule[] {
  return rules.filter((rule) => rule.field !== "ai_query" && smartRuleApplies(rule, now));
}

type DirectoryFilterQuery = {
  or: (fragment: string) => DirectoryFilterQuery;
  not: (column: string, op: "is", value: null) => DirectoryFilterQuery;
  gt: (column: string, value: string) => DirectoryFilterQuery;
  gte: (column: string, value: string) => DirectoryFilterQuery;
  lt: (column: string, value: string) => DirectoryFilterQuery;
  lte: (column: string, value: string) => DirectoryFilterQuery;
  eq: (column: string, value: string) => DirectoryFilterQuery;
};

export function applySmartRulesToQuery<T extends DirectoryFilterQuery>(
  query: T,
  rules: ScaSmartGroupRule[],
  now = new Date(),
): T {
  let next: DirectoryFilterQuery = query;
  for (const rule of rules) {
    for (const constraint of smartRuleConstraints(rule, now)) {
      if (constraint.kind === "or") next = next.or(constraint.fragment);
      else if (constraint.kind === "not_null") next = next.not(constraint.column, "is", null);
      else if (constraint.op === "gt") next = next.gt(constraint.column, constraint.value);
      else if (constraint.op === "gte") next = next.gte(constraint.column, constraint.value);
      else if (constraint.op === "lt") next = next.lt(constraint.column, constraint.value);
      else if (constraint.op === "lte") next = next.lte(constraint.column, constraint.value);
      else next = next.eq(constraint.column, constraint.value);
    }
  }
  return next as T;
}

export type ScaAiSmartGroupDraft = { name: string; rules: ScaSmartGroupRule[] };

export function parseAiSmartGroups(raw: unknown): ScaAiSmartGroupDraft[] {
  let object: unknown = raw;
  if (typeof raw === "string") {
    const trimmed = raw.trim();
    const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
    const body = fenced?.[1]?.trim() ?? trimmed;
    const start = body.indexOf("{") >= 0 ? body.indexOf("{") : body.indexOf("[");
    const end = Math.max(body.lastIndexOf("}"), body.lastIndexOf("]"));
    if (start < 0 || end <= start) return [];
    try {
      object = JSON.parse(body.slice(start, end + 1)) as unknown;
    } catch {
      return [];
    }
  }
  const rows = Array.isArray(object)
    ? object
    : object && typeof object === "object" && Array.isArray((object as { groups?: unknown }).groups)
      ? (object as { groups: unknown[] }).groups
      : object && typeof object === "object"
        ? [object]
        : [];
  const drafts: ScaAiSmartGroupDraft[] = [];
  for (const item of rows) {
    if (!item || typeof item !== "object") continue;
    const row = item as Record<string, unknown>;
    const name = typeof row.name === "string" ? row.name.trim() : "";
    const rules = parseSmartGroupRules(row.rules).filter((rule) => smartRuleApplies(rule));
    if (!name || rules.length === 0) continue;
    drafts.push({ name: name.slice(0, 80), rules });
  }
  return drafts;
}
