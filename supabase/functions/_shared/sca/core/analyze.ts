import { z } from "npm:zod@4.4.3";
import { SCA_FIELD_MAX, SCA_PROPOSABLE_KEYS, SCA_PSYCH_ORDER, SCA_VALUE_MAX } from "../constants.ts";
import { SCA_FIELD_KEYS, type ScaAiAnalysis, type ScaDossier, type ScaDraftField, type ScaSavedField, type ScaStrategySuggestion } from "../types.ts";
import { extractJson, parseTruncatedJson } from "./extractJson.ts";
import { LIBRARY_DEEP_MAX } from "./librarySummary.ts";
import { fieldsForPrompt, scaFieldCatalog } from "./fieldGuide.ts";
import { extractMotiveTags, MOTIVE_PYRAMID_TAGS, storedMotiveLabel } from "./motiveNeeds.ts";
import { dossierHeadline } from "./person.ts";
import { fieldsFromSaved, fieldsToSave, mergeExtracted } from "./review.ts";
import { nextOccasionDate } from "./historyKind.ts";
import { scaToday } from "./prompt.ts";
import { SCA_RELATION_GOALS, SCA_RELATION_STATUSES } from "./strategyPlan.ts";

const ITEM_MAX = 300;
const LIST_MAX = 6;
const PROPOSAL_MAX = 24;
const SOURCE_FOR_AI = 3000;

const text = (max: number) => z.string().trim().max(max * 2).transform((value) => value.slice(0, max));
const list = z.array(text(ITEM_MAX)).catch([]).transform((items) => items.filter(Boolean).slice(0, LIST_MAX));

const proposalSchema = z.object({
  id: z.string().min(1).max(64),
  key: z.enum(SCA_FIELD_KEYS),
  value: text(SCA_VALUE_MAX),
  reason: text(ITEM_MAX).catch(""),
});

const strengthLimitsSchema = z
  .object({ strengths: list, dependencies: list, limits: list, risks: list })
  .catch({ strengths: [], dependencies: [], limits: [], risks: [] });

const counselSchema = z
  .object({
    summary: text(1200).catch(""),
    options: z
      .array(z.object({ title: text(160), steps: list, when: text(ITEM_MAX).catch("") }))
      .catch([])
      .transform((items) => items.filter((item) => item.title).slice(0, 3)),
    avoid: list,
    nextQuestions: list,
  })
  .catch({ summary: "", options: [], avoid: [], nextQuestions: [] });

const EMPTY_STRATEGY_SUGGESTION: ScaStrategySuggestion = {
  goals: [],
  customGoal: "",
  status: "",
  weGive: "",
  theyGive: "",
  actions: [],
};

const strategyPlanSchema = z
  .object({
    goals: z
      .array(z.string())
      .catch([])
      .transform((items) => items.filter((item): item is ScaStrategySuggestion["goals"][number] => (SCA_RELATION_GOALS as readonly string[]).includes(item)).slice(0, 4)),
    customGoal: text(160).catch(""),
    status: z
      .string()
      .catch("")
      .transform((value) => ((SCA_RELATION_STATUSES as readonly string[]).includes(value) ? (value as ScaStrategySuggestion["status"]) : "")),
    weGive: text(ITEM_MAX).catch(""),
    theyGive: text(ITEM_MAX).catch(""),
    actions: z
      .array(z.object({ title: text(200), kind: z.enum(["task", "event"]).catch("task"), date: text(40).catch("") }))
      .catch([])
      .transform((items) => items.filter((item) => item.title).slice(0, 8)),
  })
  .catch(EMPTY_STRATEGY_SUGGESTION);

/** Stored shape of sca_dossiers.ai_analysis; anything malformed reads as no analysis. */
export const scaAiAnalysisSchema = z.object({
  generatedAt: z.string(),
  proposals: z.array(proposalSchema).catch([]),
  strengthLimits: strengthLimitsSchema,
  counsel: counselSchema,
  strategyPlan: z.preprocess((value) => (value == null ? {} : value), strategyPlanSchema),
});

export function readStoredAnalysis(value: unknown, now = new Date()): ScaAiAnalysis | null {
  const parsed = scaAiAnalysisSchema.safeParse(value);
  if (!parsed.success) return null;
  return { ...parsed.data, strategyPlan: withFutureActionDates(parsed.data.strategyPlan, now) };
}

export const SCA_ANALYZE_PROMPT = `Bạn là quân sư phân tích MỘT người cho người dùng, dựa trên hồ sơ Smart Contact bên dưới. Viết tiếng Việt, ngắn, cụ thể.
Chỉ dựa vào hồ sơ, lịch sử tương tác, ghi chép gốc, [tài liệu liên quan] (nếu có) và [thông tin thêm] (nếu có). Không bịa người, chức vụ, sự kiện. Điều suy ra thì ghi "(suy đoán)".
[tài liệu liên quan] là bài báo / file / link / ghi chú đã chọn để phân tích. Dùng chúng để suy luận tâm lý và chiến lược, không chỉ copypaste tiêu đề.

Trả về 4 phần:
1. proposals — đề xuất điền ô người dùng duyệt. Chỉ dùng key trong danh mục.    Ưu tiên đủ 8 ô Tâm lý & hành vi (${SCA_PSYCH_ORDER.join(", ")}) khi tài liệu/hồ sơ cho phép suy luận; thiếu căn cứ thì bỏ ô đó, đừng bịa.
   Không dùng key thinking / temperament / values / action_style / strategy.
   Chỉ đề xuất khi thêm được thông tin mới so với ô đang có. Ô "chỉ khi đoạn nói" (tên người) chỉ khi hồ sơ có nhắc người đó.
   Ô Tâm lý trừ communication và psych_shift: value là đoạn phân tích 3–5 câu có căn cứ, không chỉ vài cụm tính cách.
   psych_shift: các lần mình liên hệ với họ (gặp, gọi, nhắn), mỗi dòng ~YYYY-MM-DD|…; không lấy sự kiện đời sống/tin tức/lịch của họ.
   life_event: mốc sự kiện đời/sự nghiệp của họ (bổ nhiệm, hội nghị, bài báo…). Mỗi mốc một proposal, value "Ngày: dd/mm/yyyy" rồi xuống dòng ghi việc. Chỉ khi tài liệu/ghi chép có. Không ghi lần mình liên hệ.
   communication: 2 dòng DISC/VAKAD rồi đoạn phân tích vì sao chấm vậy và nên giao tiếp với họ thế nào.
   Ô motive: 2–6 nhãn trong ${MOTIVE_PYRAMID_TAGS.map(storedMotiveLabel).join(", ")}, cách nhau bằng dấu phẩy, không đoạn văn. Ô benefit: 1 câu ghi chú hoặc "".
   reason: căn cứ (ô hồ sơ hoặc tài liệu).
${scaFieldCatalog(SCA_PROPOSABLE_KEYS)}
2. strategyPlan — kế hoạch tab Chiến lược quan hệ (không viết vào proposals):
   goals: 1–3 giá trị trong acquaint | maintain | business | partner | learn | other
   status: new | met | cooperating | close (một cái)
   customGoal: chỉ khi other
   actions: 3–6 bước cụ thể (title, kind = task hoặc event, date dd/mm/yyyy từ hôm nay trở đi hoặc "")
   Việc nhân dịp (8/3, 20/10, 20/11, 2/9, 30/4, Noel, sinh nhật, lễ khác): lần tới của dịp đó — không bắt buộc sinh nhật. Không chắc ngày thì "".
   weGive / theyGive: mỗi bên mang lại gì, 1 câu hoặc ""
3. strengthLimits — điểm mạnh, phụ thuộc nguồn lực nào, giới hạn, rủi ro. Mỗi mục danh sách câu ngắn.
4. counsel — AI Quân Sư: summary, 2–3 options (title, steps, when), avoid, nextQuestions.
Thiếu dữ liệu thì nói rõ trong counsel.summary, đừng đoán bừa.

JSON duy nhất, không markdown:
{"proposals":[{"key":"communication","value":"","reason":""},{"key":"personality","value":"","reason":""},{"key":"motive","value":"Quyền lực, Địa vị","reason":""}],"strategyPlan":{"goals":["maintain"],"customGoal":"","status":"met","weGive":"","theyGive":"","actions":[{"title":"","kind":"task","date":""}]},"strengthLimits":{"strengths":[],"dependencies":[],"limits":[],"risks":[]},"counsel":{"summary":"","options":[{"title":"","steps":[],"when":""}],"avoid":[],"nextQuestions":[]}}`;

/** System prompt with today's Vietnam date so action dates are not last year's holiday. */
export function scaAnalyzePrompt(now = new Date()): string {
  return `${SCA_ANALYZE_PROMPT}

Hôm nay: ${scaToday(now)}. date của actions phải ≥ hôm nay. Việc nhân dịp thì lấy lần tới (lễ, 8/3, 20/10, 20/11, Noel, sinh nhật…).`;
}

function withFutureActionDates(plan: ScaStrategySuggestion, now = new Date()): ScaStrategySuggestion {
  return {
    ...plan,
    actions: plan.actions.map((item) => ({ ...item, date: nextOccasionDate(item.title, item.date, now) })),
  };
}

/** The dossier as the model reads it: every filled field grouped by tab, then the original notes. */
export function dossierForAnalysis(dossier: ScaDossier, extra?: string, libraryText = "", documentsOnly = false): string {
  if (documentsOnly) {
    // Picked documents analysed on their own: no fields and no original notes, so what comes out is what the documents say.
    const lines = [
      `Người: ${dossierHeadline(dossier)}`,
      "[chỉ dựa vào các tài liệu dưới đây; không dùng thông tin nào khác về người này; điều tài liệu không nói thì để trống]",
      libraryText.trim().slice(0, LIBRARY_DEEP_MAX),
    ];
    const added = extra?.trim();
    if (added) lines.push("[thông tin thêm]", added.slice(0, SCA_ANALYZE_EXTRA_MAX));
    return lines.join("\n");
  }
  const lines = [`Người: ${dossierHeadline(dossier)}`, ...fieldsForPrompt(dossier.fields)];
  const source = dossier.sourceText.trim();
  if (source) lines.push("[ghi chép gốc]", source.slice(0, SOURCE_FOR_AI));
  const library = libraryText.trim();
  if (library) lines.push(library.slice(0, SOURCE_FOR_AI));
  const added = extra?.trim();
  if (added) lines.push("[thông tin thêm]", added.slice(0, SCA_ANALYZE_EXTRA_MAX));
  return lines.join("\n");
}

/** "Thêm thông tin" typed or spoken before "AI phân tích". */
export const SCA_ANALYZE_EXTRA_MAX = 4000;

/** Optional extra text in the analyze request: blank means "use what the dossier has". */
export function parseAnalyzeExtra(value: unknown): string {
  if (value == null) return "";
  if (typeof value !== "string") throw new Error("Thông tin thêm chưa hợp lệ.");
  const text = value.trim();
  if (text.length > SCA_ANALYZE_EXTRA_MAX) throw new Error(`Thông tin thêm tối đa ${SCA_ANALYZE_EXTRA_MAX} ký tự.`);
  return text;
}

/** Optional library item ids from "chọn tài liệu rồi phân tích". Omit = use items marked Đưa vào AI. */
export function parseAnalyzeItemIds(value: unknown): string[] | undefined {
  if (value == null) return undefined;
  if (!Array.isArray(value)) throw new Error("Danh sách tài liệu chưa hợp lệ.");
  const ids = [...new Set(value.filter((id): id is string => typeof id === "string").map((id) => id.trim()).filter((id) => id.length >= 8 && id.length <= 64))].slice(0, 12);
  if (ids.length === 0) throw new Error("Chọn ít nhất một tài liệu.");
  return ids;
}

/** Model reply → stored analysis. Proposals keep only approvable keys with something new to say. */
export function parseAnalysis(raw: string, fields: ScaSavedField[], generatedAt: string, now = new Date()): ScaAiAnalysis | null {
  // A long analysis can hit the token limit mid-reply: keep what was written rather than fail.
  const data = (extractJson(raw) ?? parseTruncatedJson(raw)) as Record<string, unknown> | null;
  if (!data || typeof data !== "object") return null;
  const allowed = new Set(SCA_PROPOSABLE_KEYS);
  const have = fields.map((field) => `${field.key}\u0000${field.value.trim().toLowerCase()}`);
  const seen = new Set<string>();
  const proposals: ScaAiAnalysis["proposals"] = [];
  for (const item of Array.isArray(data.proposals) ? data.proposals : []) {
    const row = item as { key?: unknown; value?: unknown; reason?: unknown } | null;
    const key = typeof row?.key === "string" ? row.key : "";
    let value = typeof row?.value === "string" ? row.value.trim().slice(0, SCA_VALUE_MAX) : "";
    if (key === "motive") {
      const tags = extractMotiveTags(value);
      if (tags.length) value = tags.map(storedMotiveLabel).join(", ");
    }
    if (!allowed.has(key as never) || !value) continue;
    const token = `${key}\u0000${value.toLowerCase()}`;
    if (seen.has(token) || have.some((existing) => existing.startsWith(`${key}\u0000`) && existing.includes(value.toLowerCase()))) continue;
    seen.add(token);
    proposals.push({
      id: `p${proposals.length + 1}`,
      key: key as ScaAiAnalysis["proposals"][number]["key"],
      value,
      reason: typeof row?.reason === "string" ? row.reason.trim().slice(0, ITEM_MAX) : "",
    });
    if (proposals.length >= PROPOSAL_MAX) break;
  }
  return {
    generatedAt,
    proposals,
    strengthLimits: strengthLimitsSchema.parse(data.strengthLimits),
    counsel: counselSchema.parse(data.counsel),
    strategyPlan: withFutureActionDates(strategyPlanSchema.parse(data.strategyPlan), now),
  };
}

export type ScaProposalDecision = { accept: { id: string; value?: string }[]; reject: string[] };

/**
 * Accepted proposals go into the fields (blanks filled, text appended, identity never touched);
 * accepted and rejected ones leave the pending list. Unknown ids are ignored.
 */
export function applyProposals(
  fields: ScaSavedField[],
  analysis: ScaAiAnalysis,
  decision: ScaProposalDecision,
): { fields: ScaSavedField[]; analysis: ScaAiAnalysis; added: number } {
  const byId = new Map(analysis.proposals.map((proposal) => [proposal.id, proposal]));
  const drafts: ScaDraftField[] = [];
  const done = new Set<string>(decision.reject);
  for (const choice of decision.accept) {
    const proposal = byId.get(choice.id);
    if (!proposal) continue;
    done.add(proposal.id);
    const value = (choice.value ?? proposal.value).trim().slice(0, SCA_VALUE_MAX);
    if (value) drafts.push({ id: proposal.id, key: proposal.key, value, kind: "observation", excerpt: "" });
  }
  const merged = mergeExtracted(fieldsFromSaved(fields), drafts, { maxFields: SCA_FIELD_MAX, maxValue: SCA_VALUE_MAX });
  return {
    fields: fieldsToSave(merged.fields),
    analysis: { ...analysis, proposals: analysis.proposals.filter((proposal) => !done.has(proposal.id)) },
    added: merged.added,
  };
}
