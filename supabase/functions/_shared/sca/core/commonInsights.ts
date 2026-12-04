import type { ScaDossier, ScaFieldKey } from "../types.ts";
import { extractJson } from "./extractJson.ts";
import { dossierHeadline } from "./person.ts";

const CARD_MAX = 700;
const POINT_MAX = 120;
const WHY_MAX = 240;
const LIST_MAX = 15;

/** Fields that show what someone likes, needs, or can offer — the whole dossier, not just company. */
const CARD_KEYS: ScaFieldKey[] = [
  "alias",
  "full_name",
  "title",
  "company",
  "sector",
  "position",
  "capability",
  "experience",
  "achievement",
  "personal_note",
  "personality",
  "temperament",
  "values",
  "thinking",
  "communication",
  "motive",
  "benefit",
  "driver",
  "opportunity",
  "on_opportunity",
  "strength",
  "risk",
  "strategy",
  "partner",
  "mentioned",
  "introducer",
  "aligned",
];

export const SCA_COMMON_INSIGHTS_PROMPT = `Bạn đọc TOÀN BỘ hồ sơ Smart được đưa (mọi trường trên thẻ). Tìm hai loại kết quả, tiếng Việt, chỉ từ dữ liệu này, không bịa.

1. similarities (điểm tương đồng): cùng sở thích, cùng ngành, cùng người quen, cùng mục tiêu — kể cả khi diễn đạt khác nhau ("thích golf" / "hay chơi golf cuối tuần").
2. opportunities (cơ hội): cặp BỔ SUNG lợi ích, không cần trùng chữ. Ví dụ: một người muốn MUA đất, một người muốn BÁN đất; một người cần vốn, một người đang tìm dự án; một người cần khách, một người đang bán. Nêu rõ ai cần gì và ai đáp ứng được.

who là id có trong danh sách, ít nhất 2 người mỗi mục. point: nhãn ngắn. why: 1 câu dẫn đúng hồ sơ.
JSON duy nhất, không markdown:
{"similarities":[{"who":["id"],"point":"...","why":"..."}],"opportunities":[{"who":["id"],"point":"...","why":"..."}]}
Tối đa ${LIST_MAX} mỗi loại, chắc chắn nhất trước. Không có thì mảng rỗng.`;

export type CommonInsight = { who: string[]; point: string; why: string };

export function compactInsightCard(dossier: ScaDossier): string {
  const bits = dossier.fields
    .filter((field) => CARD_KEYS.includes(field.key) && field.value.trim())
    .map((field) => `${field.key}: ${field.value.trim().replace(/\s+/g, " ")}`);
  const source = (dossier.sourceText ?? "").trim().replace(/\s+/g, " ");
  const head = [`id: ${dossier.id}`, `name: ${dossierHeadline(dossier)}`];
  if (source) head.push(`source: ${source}`);
  return [...head, ...bits].join(" | ").slice(0, CARD_MAX);
}

function readList(raw: unknown, allowed: Set<string>): CommonInsight[] {
  const list = Array.isArray(raw) ? raw : [];
  const out: CommonInsight[] = [];
  const seen = new Set<string>();
  for (const item of list) {
    if (!item || typeof item !== "object") continue;
    const row = item as { who?: unknown; point?: unknown; why?: unknown };
    const who = [...new Set((Array.isArray(row.who) ? row.who : []).filter((id): id is string => typeof id === "string" && allowed.has(id)))];
    if (who.length < 2) continue;
    const point = typeof row.point === "string" ? row.point.trim().slice(0, POINT_MAX) : "";
    const why = typeof row.why === "string" ? row.why.trim().slice(0, WHY_MAX) : "";
    if (!point && !why) continue;
    const key = `${who.slice().sort().join("|")}::${(point || why).toLowerCase()}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ who, point: point || why, why });
    if (out.length >= LIST_MAX) break;
  }
  return out;
}

export function parseCommonInsights(raw: string, allowed: Set<string>): { similarities: CommonInsight[]; opportunities: CommonInsight[] } {
  const parsed = extractJson(raw) as { similarities?: unknown; opportunities?: unknown } | null;
  return {
    similarities: readList(parsed?.similarities, allowed),
    opportunities: readList(parsed?.opportunities, allowed),
  };
}
