import { SCA_FIELD_TAB } from "../constants.ts";
import type { ScaAiAnalysis, ScaTabId } from "../types.ts";
import { nextOccasionDate } from "./historyKind.ts";

export const SCA_RELATION_GOALS = ["acquaint", "maintain", "business", "partner", "learn", "other"] as const;
export type ScaRelationGoal = (typeof SCA_RELATION_GOALS)[number];

export const SCA_RELATION_STATUSES = ["new", "met", "cooperating", "close"] as const;
export type ScaRelationStatus = (typeof SCA_RELATION_STATUSES)[number];

export const SCA_ACTION_KINDS = ["task", "event"] as const;
export type ScaActionKind = (typeof SCA_ACTION_KINDS)[number];

export const SCA_ACTION_STATUSES = ["todo", "doing", "done"] as const;
export type ScaActionStatus = (typeof SCA_ACTION_STATUSES)[number];

export type ScaStrategyAction = {
  id: string;
  title: string;
  kind: ScaActionKind;
  date: string;
  status: ScaActionStatus;
};

export type ScaStrategyPlan = {
  v: 1;
  goals: ScaRelationGoal[];
  customGoal: string;
  status: ScaRelationStatus | "";
  weGive: string;
  theyGive: string;
  actions: ScaStrategyAction[];
};

export const EMPTY_STRATEGY_PLAN: ScaStrategyPlan = {
  v: 1,
  goals: [],
  customGoal: "",
  status: "",
  weGive: "",
  theyGive: "",
  actions: [],
};

function isGoal(raw: string): raw is ScaRelationGoal {
  return (SCA_RELATION_GOALS as readonly string[]).includes(raw);
}

function isStatus(raw: string): raw is ScaRelationStatus {
  return (SCA_RELATION_STATUSES as readonly string[]).includes(raw);
}

function isActionKind(raw: string): raw is ScaActionKind {
  return (SCA_ACTION_KINDS as readonly string[]).includes(raw);
}

function isActionStatus(raw: string): raw is ScaActionStatus {
  return (SCA_ACTION_STATUSES as readonly string[]).includes(raw);
}

function asActions(raw: unknown, now: Date): ScaStrategyAction[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((item, index): ScaStrategyAction | null => {
      if (!item || typeof item !== "object") return null;
      const row = item as Record<string, unknown>;
      const title = typeof row.title === "string" ? row.title.trim() : "";
      if (!title) return null;
      const status = typeof row.status === "string" && isActionStatus(row.status) ? row.status : "todo";
      const date = typeof row.date === "string" ? row.date.trim().slice(0, 40) : "";
      return {
        id: typeof row.id === "string" && row.id ? row.id : `a${index}`,
        title: title.slice(0, 200),
        kind: typeof row.kind === "string" && isActionKind(row.kind) ? row.kind : "task",
        date: status === "todo" ? nextOccasionDate(title, date, now) : date,
        status,
      };
    })
    .filter((item): item is ScaStrategyAction => item != null);
}

function birthOf(fields: { key: string; value: string }[]): string {
  return fields.find((field) => field.key === "birth_date")?.value.trim() ?? "";
}

/** Living plan lives in the `strategy` field as JSON. Older free text is kept as a custom note. */
export function readStrategyPlan(value: string, now = new Date()): ScaStrategyPlan {
  const trimmed = value.trim();
  if (!trimmed) return { ...EMPTY_STRATEGY_PLAN, goals: [], actions: [] };
  if (trimmed.startsWith("{")) {
    try {
      const raw = JSON.parse(trimmed) as Record<string, unknown>;
      if (raw && raw.v === 1) {
        const goals = Array.isArray(raw.goals) ? raw.goals.filter((item): item is ScaRelationGoal => typeof item === "string" && isGoal(item)) : [];
        return {
          v: 1,
          goals,
          customGoal: typeof raw.customGoal === "string" ? raw.customGoal.trim().slice(0, 200) : "",
          status: typeof raw.status === "string" && isStatus(raw.status) ? raw.status : "",
          weGive: typeof raw.weGive === "string" ? raw.weGive.slice(0, 200) : "",
          theyGive: typeof raw.theyGive === "string" ? raw.theyGive.slice(0, 200) : "",
          actions: asActions(raw.actions, now),
        };
      }
    } catch {
      /* fall through to legacy text */
    }
  }
  return { ...EMPTY_STRATEGY_PLAN, goals: [], actions: [], customGoal: trimmed.slice(0, 200) };
}

export function writeStrategyPlan(plan: ScaStrategyPlan): string {
  return JSON.stringify({
    v: 1,
    goals: plan.goals,
    customGoal: plan.customGoal.trim().slice(0, 200),
    status: plan.status,
    weGive: plan.weGive.trim().slice(0, 200),
    theyGive: plan.theyGive.trim().slice(0, 200),
    actions: plan.actions.map((item) => ({
      id: item.id,
      title: item.title.trim().slice(0, 200),
      kind: item.kind,
      date: item.date.trim().slice(0, 40),
      status: item.status,
    })),
  });
}

export function strategyPlanFilled(plan: ScaStrategyPlan): boolean {
  return plan.goals.length > 0 || Boolean(plan.status) || plan.actions.length > 0 || Boolean(plan.weGive.trim()) || Boolean(plan.theyGive.trim()) || Boolean(plan.customGoal.trim());
}

/** One line for overview / meeting notes. Empty plan → "". JSON is never returned. */
export function strategyPlanPreview(
  value: string,
  label: {
    goal: (id: ScaRelationGoal) => string;
    status: (id: ScaRelationStatus) => string;
    actions: (count: number) => string;
  },
): string {
  const plan = readStrategyPlan(value);
  if (!strategyPlanFilled(plan)) return "";
  const goals = plan.goals.map(label.goal);
  if (plan.customGoal) goals.push(plan.customGoal);
  const parts: string[] = [];
  if (goals.length) parts.push(goals.join(", "));
  if (plan.status) parts.push(label.status(plan.status));
  if (plan.actions.length) parts.push(label.actions(plan.actions.length));
  return parts.join(" · ");
}

/** At most three action titles from the older strategy fields, for the user to pick. */
export function suggestActionsFromFields(fields: { key: string; value: string }[]): string[] {
  const text = fields
    .filter((field) => field.key === "opportunity" || field.key === "trust_building" || field.key === "counsel")
    .map((field) => field.value)
    .join("\n");
  const lines = text
    .split(/[\n•\-]+/)
    .map((line) => line.replace(/^\d+[.)]\s*/, "").trim())
    .filter((line) => line.length >= 8);
  const seen = new Set<string>();
  const out: string[] = [];
  for (const line of lines) {
    const key = line.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(line.slice(0, 120));
    if (out.length === 3) break;
  }
  return out;
}

export function newActionId(): string {
  return `a${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}

export type ScaActionSuggestion = { title: string; kind: ScaActionKind; date: string };

/** True when "AI phân tích" returned a plan the strategy tab can show. */
export function strategySuggestionReady(ai?: { goals: unknown[]; status: string; actions: unknown[]; weGive?: string; theyGive?: string } | null): boolean {
  return Boolean(ai && (ai.actions.length || ai.goals.length || ai.status || ai.weGive?.trim() || ai.theyGive?.trim()));
}

/** AI plan actions first, then leftover lines from older strategy fields. */
export function suggestActionsFromAnalysis(
  plan: ScaStrategyPlan,
  fields: { key: string; value: string }[],
  ai?: { actions: ScaActionSuggestion[] } | null,
  now = new Date(),
): ScaActionSuggestion[] {
  const taken = new Set(plan.actions.map((item) => item.title.toLowerCase()));
  const out: ScaActionSuggestion[] = [];
  const birth = birthOf(fields);
  for (const item of ai?.actions ?? []) {
    const title = item.title.trim();
    const key = title.toLowerCase();
    if (!title || taken.has(key)) continue;
    taken.add(key);
    out.push({
      title: title.slice(0, 200),
      kind: item.kind === "event" ? "event" : "task",
      date: nextOccasionDate(title, item.date.trim(), now, birth),
    });
  }
  for (const title of suggestActionsFromFields(fields)) {
    const key = title.toLowerCase();
    if (taken.has(key)) continue;
    taken.add(key);
    out.push({ title, kind: "task", date: "" });
  }
  return out;
}

/** Fill empty direction fields and append new action titles from the AI plan. */
export function applyStrategySuggestion(
  plan: ScaStrategyPlan,
  ai: { goals: ScaRelationGoal[]; customGoal: string; status: ScaRelationStatus | ""; actions: ScaActionSuggestion[] },
  fields: { key: string; value: string }[] = [],
): ScaStrategyPlan {
  const extra = suggestActionsFromAnalysis(plan, fields, ai).map((item) => ({
    id: newActionId(),
    title: item.title,
    kind: item.kind,
    date: item.date,
    status: "todo" as const,
  }));
  return {
    ...plan,
    goals: plan.goals.length ? plan.goals : ai.goals,
    customGoal: plan.customGoal.trim() || ai.customGoal,
    status: plan.status || ai.status,
    actions: [...plan.actions, ...extra],
  };
}

/** After analysing library docs, open the tab that received something — not always profile. */
export function tabAfterLibraryAnalyze(analysis: ScaAiAnalysis | null): ScaTabId | null {
  if (!analysis) return null;
  if (analysis.proposals.some((proposal) => SCA_FIELD_TAB[proposal.key] === "personality")) return "personality";
  if (strategySuggestionReady(analysis.strategyPlan)) return "strategy";
  if (analysis.proposals.length) return SCA_FIELD_TAB[analysis.proposals[0]!.key];
  return null;
}
