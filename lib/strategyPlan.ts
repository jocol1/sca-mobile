/** Strategy plan JSON in field `strategy` — same shape as CRM. */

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

export const GOAL_LABEL: Record<ScaRelationGoal, string> = {
  acquaint: "Làm quen",
  maintain: "Duy trì",
  business: "Kinh doanh",
  partner: "Đối tác",
  learn: "Học hỏi",
  other: "Khác",
};

export const STATUS_LABEL: Record<ScaRelationStatus, string> = {
  new: "Mới biết",
  met: "Đã gặp",
  cooperating: "Đang hợp tác",
  close: "Thân thiết",
};

export const ACTION_STATUS_LABEL: Record<ScaActionStatus, string> = {
  todo: "Chưa làm",
  doing: "Đang làm",
  done: "Xong",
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

function asActions(raw: unknown): ScaStrategyAction[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((item, index): ScaStrategyAction | null => {
      if (!item || typeof item !== "object") return null;
      const row = item as Record<string, unknown>;
      const title = typeof row.title === "string" ? row.title.trim() : "";
      if (!title) return null;
      return {
        id: typeof row.id === "string" && row.id ? row.id : `a${index}`,
        title: title.slice(0, 200),
        kind: typeof row.kind === "string" && isActionKind(row.kind) ? row.kind : "task",
        date: typeof row.date === "string" ? row.date.trim().slice(0, 40) : "",
        status: typeof row.status === "string" && isActionStatus(row.status) ? row.status : "todo",
      };
    })
    .filter((item): item is ScaStrategyAction => item != null);
}

export function readStrategyPlan(value: string): ScaStrategyPlan {
  const trimmed = value.trim();
  if (!trimmed) return { ...EMPTY_STRATEGY_PLAN, goals: [], actions: [] };
  if (trimmed.startsWith("{")) {
    try {
      const raw = JSON.parse(trimmed) as Record<string, unknown>;
      if (raw && raw.v === 1) {
        const goals = Array.isArray(raw.goals)
          ? raw.goals.filter((item): item is ScaRelationGoal => typeof item === "string" && isGoal(item))
          : [];
        return {
          v: 1,
          goals,
          customGoal: typeof raw.customGoal === "string" ? raw.customGoal.trim().slice(0, 200) : "",
          status: typeof raw.status === "string" && isStatus(raw.status) ? raw.status : "",
          weGive: typeof raw.weGive === "string" ? raw.weGive.slice(0, 200) : "",
          theyGive: typeof raw.theyGive === "string" ? raw.theyGive.slice(0, 200) : "",
          actions: asActions(raw.actions),
        };
      }
    } catch {
      /* legacy */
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

export function newActionId(): string {
  return `a${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}

export function cycleStatus(status: ScaActionStatus): ScaActionStatus {
  if (status === "todo") return "doing";
  if (status === "doing") return "done";
  return "todo";
}

/** Gợi ý bước từ opportunity / trust_building / counsel. */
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
