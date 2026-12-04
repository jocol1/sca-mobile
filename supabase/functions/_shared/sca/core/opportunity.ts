import type { ScaDossier, ScaFieldKey } from "../types.ts";
import { dossierHeadline } from "./person.ts";
import { extractJson } from "./extractJson.ts";

export const SCA_OPPORTUNITY_QUERY_MAX = 500;
export const SCA_OPPORTUNITY_TURNS_MAX = 6;
const TURN_TEXT_MAX = 1500;
const CARD_MAX = 450;
const REASON_MAX = 300;
const REPLY_MAX = 1500;

export const SCA_OPPORTUNITY_PROMPT = `Bạn là trợ lý tìm cơ hội trong danh bạ Smart Contact của người dùng. Trả lời bằng tiếng Việt, ngắn gọn.
Bạn chỉ biết những gì ghi trong danh sách hồ sơ bên dưới và trong cuộc trò chuyện.

Khi người dùng nêu một nhu cầu (ví dụ "tôi muốn làm về thiết kế"):
- Chỉ chọn người có thông tin trong hồ sơ liên quan TRỰC TIẾP tới nhu cầu (ngành, chức vụ, công ty, kinh nghiệm, cơ hội, động cơ, quan hệ…).
- Mỗi người chọn phải kèm lý do cụ thể, dẫn đúng thông tin trong hồ sơ của họ. Không suy diễn xa.
- Không có ai phù hợp thì picks để rỗng và nói thẳng là chưa thấy ai, gợi ý nên ghi thêm thông tin gì. Không chọn đại cho có.

Khi người dùng hỏi tiếp về câu trả lời trước (ví dụ "tại sao anh Phú phù hợp?"):
- Trả lời câu hỏi trong reply, dựa trên hồ sơ. Nếu thực ra người đó không phù hợp thì nói thật.
- picks chỉ chứa người đang được bàn tới (có thể rỗng).

Chỉ dùng id có trong danh sách. Không bịa người, chức vụ hay sự kiện.
Trả JSON duy nhất, không markdown:
{"reply":"câu trả lời cho người dùng","picks":[{"id":"uuid-có-trong-danh-sách","reason":"vì sao người này hợp"}]}`;

/** Fields that say what a person does and could open; identity and long notes cut to fit the prompt. */
const CARD_KEYS: ScaFieldKey[] = [
  "alias", "full_name", "title", "company", "sector", "position", "capability", "experience", "achievement",
  "personal_note", "strength", "motive", "benefit", "driver", "partner", "opportunity", "introducer", "mentioned",
];

export function compactDossierCard(dossier: ScaDossier): string {
  const bits = dossier.fields
    .filter((field) => CARD_KEYS.includes(field.key) && field.value.trim())
    .map((field) => `${field.key}: ${field.value.trim().replace(/\s+/g, " ")}`);
  return [`id: ${dossier.id}`, `name: ${dossierHeadline(dossier)}`, ...bits].join(" | ").slice(0, CARD_MAX);
}

export type ScaOpportunityTurn = { role: "user" | "assistant"; content: string };
export type ScaOpportunityPick = { id: string; reason: string };
export type ScaOpportunityAnswer = { reply: string; picks: ScaOpportunityPick[] };

export function parseOpportunityInput(body: unknown): { query: string; history: ScaOpportunityTurn[] } {
  const input = (body ?? {}) as { query?: unknown; history?: unknown };
  const query = typeof input.query === "string" ? input.query.trim() : "";
  if (!query) throw new Error("Nhập việc cần tìm cơ hội.");
  if (query.length > SCA_OPPORTUNITY_QUERY_MAX) throw new Error("Câu hỏi tìm cơ hội ngắn hơn.");
  const raw = Array.isArray(input.history) ? input.history : [];
  const history = raw
    .filter(
      (turn): turn is ScaOpportunityTurn =>
        Boolean(turn) &&
        (turn.role === "user" || turn.role === "assistant") &&
        typeof turn.content === "string" &&
        turn.content.trim().length > 0,
    )
    .slice(-SCA_OPPORTUNITY_TURNS_MAX)
    .map((turn) => ({ role: turn.role, content: turn.content.trim().slice(0, TURN_TEXT_MAX) }));
  return { query, history };
}

/** The model's JSON, keeping only people who exist, once each, in its order. */
export function parseOpportunityAnswer(raw: string, allowed: Set<string>): ScaOpportunityAnswer {
  const parsed = extractJson(raw) as { reply?: unknown; picks?: unknown } | null;
  const reply = typeof parsed?.reply === "string" ? parsed.reply.trim().slice(0, REPLY_MAX) : "";
  const list = Array.isArray(parsed?.picks) ? parsed.picks : [];
  const seen = new Set<string>();
  const picks: ScaOpportunityPick[] = [];
  for (const item of list) {
    const pick = item as { id?: unknown; reason?: unknown } | null;
    const id = typeof pick?.id === "string" ? pick.id : "";
    if (!allowed.has(id) || seen.has(id)) continue;
    seen.add(id);
    picks.push({ id, reason: typeof pick?.reason === "string" ? pick.reason.trim().slice(0, REASON_MAX) : "" });
  }
  return { reply, picks };
}
