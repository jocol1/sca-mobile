import { extractJson } from "./extractJson.ts";
import { readHistoryRecord, viDateToIso } from "./historyKind.ts";

/**
 * "Xu hướng quan hệ": closeness over time, kept as lines in `psych_shift`. The chart's dates are the times we
 * contacted them (`interaction`), not events in their life. `psych_shift` only stamps closeness onto those dates.
 *
 *   #ai|Quan hệ nhìn chung đang tốt lên…                              ← the latest "AI nhận xét"
 *   ~2026-05-05|close|working|recover|Kết nối lại và tiếp tục trao đổi.
 *
 * A line without "~" or "#ai|" (an older paragraph, an AI answer appended later) is kept as a note-only entry.
 */
export const RELATION_STATES = ["new", "social", "close", "bonded", "broken"] as const;
export const COOP_STATES = ["none", "working", "done"] as const;
export const RELATION_TRENDS = ["start", "up", "steady", "down", "recover", "unknown"] as const;

export type RelationState = (typeof RELATION_STATES)[number];
export type CoopState = (typeof COOP_STATES)[number];
export type RelationTrend = (typeof RELATION_TRENDS)[number];

export type RelationMilestone = {
  /** `YYYY-MM-DD`, `YYYY-MM` (only the month is remembered), or "" for an older note without a date. */
  date: string;
  relation: RelationState | "";
  coop: CoopState | "";
  trend: RelationTrend | "";
  note: string;
};

export type RelationTimeline = { items: RelationMilestone[]; comment: string };

export const RELATION_NOTE_MAX = 300;
export const RELATION_COMMENT_MAX = 600;
const MARK = "~";
const AI_MARK = "#ai|";

/** The chart's vertical scale, lowest first: "Gián đoạn" sits under "Mới quen". */
export const RELATION_SCALE: readonly RelationState[] = ["broken", "new", "social", "close", "bonded"];

function oneOf<T extends string>(list: readonly T[], value: string): T | "" {
  return (list as readonly string[]).includes(value) ? (value as T) : "";
}

function oneLine(text: string, max: number): string {
  return text.replace(/\s*\n\s*/g, " ").trim().slice(0, max);
}

export function isMilestoneDate(value: string): boolean {
  return /^\d{4}-(0[1-9]|1[0-2])(-(0[1-9]|[12]\d|3[01]))?$/.test(value);
}

export function parseRelationTimeline(value: string): RelationMilestone[] {
  return value
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith(AI_MARK))
    .map((line): RelationMilestone => {
      if (!line.startsWith(MARK)) return { date: "", relation: "", coop: "", trend: "", note: line };
      const [date = "", relation = "", coop = "", trend = "", ...rest] = line.slice(MARK.length).split("|");
      return {
        date: isMilestoneDate(date.trim()) ? date.trim() : "",
        relation: oneOf(RELATION_STATES, relation.trim()),
        coop: oneOf(COOP_STATES, coop.trim()),
        trend: oneOf(RELATION_TRENDS, trend.trim()),
        note: rest.join("|").trim(),
      };
    });
}

export function readRelationTimeline(value: string): RelationTimeline {
  const comment = value
    .split("\n")
    .map((line) => line.trim())
    .find((line) => line.startsWith(AI_MARK));
  return { items: parseRelationTimeline(value), comment: comment ? comment.slice(AI_MARK.length).trim() : "" };
}

export function writeRelationTimeline(items: readonly RelationMilestone[], comment = ""): string {
  const lines = items
    .map((item) => {
      const note = oneLine(item.note, RELATION_NOTE_MAX);
      if (!item.date && !item.relation && !item.coop && !item.trend) return note;
      return `${MARK}${item.date}|${item.relation}|${item.coop}|${item.trend}|${note}`;
    })
    .filter(Boolean);
  const ai = oneLine(comment, RELATION_COMMENT_MAX);
  return [ai ? `${AI_MARK}${ai}` : "", ...lines].filter(Boolean).join("\n");
}

/** Newest first; entries without a date (older notes) last, in their written order. */
export function sortRelationTimeline<T extends { date: string }>(items: readonly T[]): T[] {
  return items
    .map((item, index) => ({ item, index }))
    .sort((left, right) => {
      if (!left.item.date || !right.item.date) return (left.item.date ? 0 : 1) - (right.item.date ? 0 : 1) || left.index - right.index;
      return right.item.date.localeCompare(left.item.date) || left.index - right.index;
    })
    .map((entry) => entry.item);
}

/** The newest milestone's closeness / cooperation / trend — a new mốc starts from here. */
export function previousRelationStatus(items: readonly RelationMilestone[]): Pick<RelationMilestone, "relation" | "coop" | "trend"> {
  const latest = sortRelationTimeline(items).find((item) => item.relation || item.coop || item.trend);
  return { relation: latest?.relation ?? "", coop: latest?.coop ?? "", trend: latest?.trend ?? "" };
}

/** Month precision (`YYYY-MM`) shows as "Tháng 05/2026", a full date as "23/05/2021". */
export function milestoneDateParts(date: string): { kind: "month" | "day"; label: string } | null {
  if (!isMilestoneDate(date)) return null;
  const [year, month, day] = date.split("-");
  return day ? { kind: "day", label: `${day}/${month}/${year}` } : { kind: "month", label: `${month}/${year}` };
}

/** Position on the chart's scale (0 = Gián đoạn … 4 = Gắn bó); null without a relationship state. */
export function relationLevel(state: RelationMilestone["relation"]): number | null {
  const index = RELATION_SCALE.indexOf(state as RelationState);
  return index < 0 ? null : index;
}

/**
 * Chart / AI rows: one per dated contact. Closeness comes from a psych_shift line on the same day (or month),
 * then carries forward to later contacts. A psych_shift date with no matching contact (their job, news, calendar)
 * is not a point.
 */
export function trendItemsFromContacts(history: readonly string[], psych: readonly RelationMilestone[]): RelationMilestone[] {
  const statusByDate = new Map<string, Pick<RelationMilestone, "relation" | "coop" | "trend">>();
  for (const item of psych) {
    if (!item.date || !item.relation) continue;
    statusByDate.set(item.date, { relation: item.relation, coop: item.coop, trend: item.trend });
  }
  const contacts = history
    .map((value) => {
      const entry = readHistoryRecord(value);
      const date = viDateToIso(entry.when);
      return date ? { date, note: [entry.title, entry.body].filter(Boolean).join(" — ") } : null;
    })
    .filter((row): row is { date: string; note: string } => Boolean(row))
    .sort((left, right) => left.date.localeCompare(right.date) || left.note.localeCompare(right.note));
  let last: Pick<RelationMilestone, "relation" | "coop" | "trend"> = { relation: "", coop: "", trend: "" };
  return contacts.map((row) => {
    const hit = statusByDate.get(row.date) ?? statusByDate.get(row.date.slice(0, 7));
    if (hit) last = hit;
    return { date: row.date, relation: last.relation, coop: last.coop, trend: last.trend, note: row.note };
  });
}

/** Milestones with a date and a relationship state, oldest first: the points of the chart. */
export function relationChartPoints<T extends RelationMilestone>(items: readonly T[]): (T & { level: number })[] {
  return sortRelationTimeline(items)
    .reverse()
    .flatMap((item) => {
      const level = relationLevel(item.relation);
      return item.date && level !== null ? [{ ...item, level }] : [];
    });
}

// ── AI nhận xét ─────────────────────────────────────────────────────────────

export const SCA_RELATION_TREND_PROMPT = `Bạn đọc các lần người dùng liên hệ với một người trong danh bạ, rồi nhận xét xu hướng quan hệ.
Mỗi mốc là một lần người dùng gặp / gọi / nhắn / email với họ: thời điểm, trạng thái quan hệ (Gián đoạn < Mới quen < Xã giao < Thân thiết < Gắn bó), tình trạng hợp tác, xu hướng và ghi chú lần liên hệ.
Không dùng sự kiện đời sống, tin tức, bổ nhiệm, hội nghị hay lịch của họ — chỉ các lần người dùng tiếp xúc.
Viết 2–4 câu, ngắn gọn, cho người dùng đọc: quan hệ nhìn chung đang đi lên hay đi xuống, giai đoạn nào thay đổi rõ và vì sao (dựa vào ghi chú), hiện đang ở mức nào. Có thể kết bằng một gợi ý ngắn nên làm gì tiếp.
Chỉ dựa vào các mốc được đưa. Không bịa sự việc.
JSON duy nhất, không markdown: {"comment":""}`;

type LabelOf = (kind: "relation" | "coop" | "trend", value: string) => string;

export function relationTrendUserMessage(name: string, items: readonly RelationMilestone[], labelOf: LabelOf): string {
  const lines = sortRelationTimeline(items)
    .reverse()
    .map((item) => {
      const when = milestoneDateParts(item.date)?.label ?? "không rõ ngày";
      const facts = [
        item.relation ? `quan hệ: ${labelOf("relation", item.relation)}` : "",
        item.coop ? `hợp tác: ${labelOf("coop", item.coop)}` : "",
        item.trend ? `xu hướng: ${labelOf("trend", item.trend)}` : "",
      ].filter(Boolean);
      return `- ${when}${facts.length ? ` · ${facts.join(" · ")}` : ""}${item.note ? ` — ${item.note}` : ""}`;
    });
  return [`Người: ${name}`, "Các mốc (cũ đến mới):", ...lines].join("\n");
}

export function parseRelationComment(raw: string): string {
  const json = extractJson(raw) as { comment?: unknown } | null;
  const comment = json && typeof json === "object" && typeof json.comment === "string" ? json.comment : "";
  return oneLine(comment, RELATION_COMMENT_MAX);
}
