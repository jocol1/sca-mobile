import { SCA_TAB_IDS, type ScaFieldKey, type ScaTabId } from "./types.ts";

/** Tab of each field. Old keys keep their data; only the tab they show in moved. */
export const SCA_FIELD_TAB: Record<ScaFieldKey, ScaTabId> = {
  // 1 Hồ sơ nhân vật
  alias: "profile",
  full_name: "profile",
  phone: "profile",
  birth_date: "profile",
  company: "profile",
  title: "profile",
  sector: "profile",
  hometown: "profile",
  position: "profile",
  capability: "profile",
  experience: "profile",
  achievement: "profile",
  personal_note: "profile",
  portrait: "profile",
  // 2 Tâm lý & hành vi — the 8 sections of SCA_PSYCH_ORDER; order here is the order shown
  communication: "personality",
  personality: "personality",
  decision_style: "personality",
  on_opportunity: "personality",
  on_pressure: "personality",
  on_conflict: "personality",
  relationship_style: "personality",
  psych_shift: "personality",
  // Older criteria (SCA_QUIET_KEYS): shown only when a dossier already has them
  temperament: "personality",
  values: "personality",
  thinking: "personality",
  action_style: "personality",
  // 3 Động cơ & lợi ích
  motive: "motive",
  benefit: "motive",
  driver: "motive",
  priority: "motive",
  // 4 Mạng lưới quan hệ — the 8-role map lives here; the old "Quyền lực & ảnh hưởng" fields stay saved but hidden (SCA_QUIET_KEYS)
  power_source: "relations",
  influenced_by: "relations",
  influences: "relations",
  above: "relations",
  approver: "relations",
  respected: "relations",
  advisor: "relations",
  aligned: "relations",
  introducer: "relations",
  rival: "relations",
  trusted: "relations",
  partner: "relations",
  mentioned: "relations",
  link: "relations",
  // Điểm mạnh / hạn chế sit on Hồ sơ nhân vật; still quiet so leftover rows stay off
  strength: "profile",
  risk: "profile",
  // 5 Lịch sử tương tác
  interaction: "history",
  life_event: "library",
  commitment: "history",
  deadline: "history",
  // 6 Chiến lược quan hệ
  strategy: "strategy",
  trust_building: "strategy",
  opportunity: "strategy",
  // 7 AI Quân Sư is written by AI; "counsel" (next step / next questions) is typed in tab 6
  counsel: "strategy",
};

export const SCA_REVIEW_TABS: ScaTabId[] = [...SCA_TAB_IDS];

/**
 * Keys no longer asked for or shown (history is just date + text). Kept in the key list so dossiers
 * saved with them still load; AI analysis still reads them.
 */
export const SCA_RETIRED_KEYS: ReadonlySet<ScaFieldKey> = new Set<ScaFieldKey>(["commitment", "deadline", "link", "partner"]);

/** "Tâm lý & hành vi": 8 sections, each one question, in display order. */
export const SCA_PSYCH_ORDER: ScaFieldKey[] = [
  "communication",
  "personality",
  "decision_style",
  "on_opportunity",
  "on_pressure",
  "on_conflict",
  "relationship_style",
  "psych_shift",
];

/**
 * Retired criteria: older "Tâm lý & hành vi" ones (shown under "Thông tin khác" when a dossier has them) and the
 * removed "Quyền lực & ảnh hưởng" and "Điểm mạnh & giới hạn" tabs. Kept so saved data loads, but no blank row, no manual-form input,
 * and AI no longer proposes or extracts them.
 */
export const SCA_QUIET_KEYS: ReadonlySet<ScaFieldKey> = new Set<ScaFieldKey>(["temperament", "values", "thinking", "action_style", "power_source", "influenced_by", "strength", "risk"]);

/** Heading before the first older criterion in a list ("Thông tin khác"). */
export function startsQuietBlock(keys: readonly ScaFieldKey[], index: number): boolean {
  return SCA_QUIET_KEYS.has(keys[index]) && (index === 0 || !SCA_QUIET_KEYS.has(keys[index - 1]));
}

/**
 * Keys kept as dated entries ("Ngày: dd/mm/yyyy" + text), newest added as a new row:
 * history, and current priorities, which change from one period to the next.
 */
export const SCA_DATED_KEYS: ReadonlySet<ScaFieldKey> = new Set<ScaFieldKey>(["interaction", "life_event", "priority"]);

/** How each tab is run: the user types it, AI proposes and the user approves, or AI writes it. */
export type ScaTabMode = "input" | "assisted" | "auto";

export const SCA_TAB_MODE: Record<ScaTabId, ScaTabMode> = {
  profile: "input",
  personality: "assisted",
  motive: "assisted",
  relations: "assisted",
  history: "input",
  strategy: "assisted",
  counsel: "auto",
  library: "input",
};

/** Keys AI may propose on assisted tabs. Strategy uses strategyPlan, not 500-char field proposals. */
export const SCA_PROPOSABLE_KEYS: ScaFieldKey[] = (Object.keys(SCA_FIELD_TAB) as ScaFieldKey[]).filter((key) => {
  if (SCA_RETIRED_KEYS.has(key) || SCA_QUIET_KEYS.has(key) || key === "above") return false;
  // Life events live on Tài liệu (input tab) but AI still extracts them from documents.
  if (key === "life_event") return true;
  return SCA_TAB_MODE[SCA_FIELD_TAB[key]] === "assisted" && SCA_FIELD_TAB[key] !== "strategy";
});

export const SCA_SOURCE_MAX = 8000;
export const SCA_VALUE_MAX = 500;
/** Living relationship plan (JSON) on the `strategy` field. */
export const SCA_STRATEGY_VALUE_MAX = 4000;
/** Longest value of a field: the living plan (strategy) and the relationship timeline hold many entries. */
export function scaValueMaxOf(key: string): number {
  return key === "strategy" || key === "psych_shift" ? SCA_STRATEGY_VALUE_MAX : SCA_VALUE_MAX;
}
export const SCA_EXCERPT_MAX = 240;
export const SCA_FIELD_MAX = 80;
export const SCA_LIST_LIMIT = 100;
