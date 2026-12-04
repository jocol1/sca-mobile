import { z } from "npm:zod@4.4.3";
import type { ScaDossier } from "../types.ts";
import { advisorById, isAdvisorId, SCA_ADVISORS, type ScaAdvisor, type ScaAdvisorId } from "./advisors.ts";
import { dossierForAnalysis } from "./analyze.ts";
import { extractJson, parseTruncatedJson } from "./extractJson.ts";

/** Prompts and parsers for the AI Quân Sư tab: one advisor, council of 2–3, before/after a meeting. */

const ITEM_MAX = 240;
const LIST_MAX = 5;
const INSIGHT_MAX = 500;
const NOTE_MAX = 1000;
export const SCA_ADVISOR_GOAL_MAX = 300;
export const SCA_ADVISOR_HAPPENED_MAX = 4000;

const text = (max: number) =>
  z
    .string()
    .trim()
    .catch("")
    .transform((value) => value.slice(0, max));
const list = (max = LIST_MAX) =>
  z
    .array(text(ITEM_MAX))
    .catch([])
    .transform((items) => items.filter(Boolean).slice(0, max));
const confidence = z.coerce
  .number()
  .catch(0)
  .transform((value) => (Number.isFinite(value) ? Math.round(Math.min(100, Math.max(0, value))) : 0));

const stepSchema = z.object({ found: list(4), insight: text(INSIGHT_MAX), confidence, sources: list(4) });
export type ScaAdvisorStep = z.infer<typeof stepSchema>;

const EMPTY_STEP: ScaAdvisorStep = { found: [], insight: "", confidence: 0, sources: [] };

const planSchema = z.object({
  summary: text(800),
  approach: list(),
  talkPoints: list(),
  avoid: list(),
  nextQuestions: list(),
});
export type ScaAdvisorPlanBody = z.infer<typeof planSchema>;

export type ScaAdvisorPick = { advisorId: ScaAdvisorId; reason: string };
export type ScaAdvisorPlanMode = "single" | "council";
export type ScaCouncilAnalysis = { advisorId: ScaAdvisorId; steps: ScaAdvisorStep[] };

/** A saved "bản tham mưu" (one row of sca_advisor_plans). */
export type ScaAdvisorPlan = {
  id: string;
  dossierId: string;
  mode: ScaAdvisorPlanMode;
  advisorIds: ScaAdvisorId[];
  steps: ScaAdvisorStep[];
  notes: string[];
  plan: ScaAdvisorPlanBody;
  createdAt: string;
};

const afterSchema = z.object({
  summary: text(800),
  learned: list(),
  next: list(),
  historyLine: text(ITEM_MAX),
});
export type ScaAdvisorAfter = z.infer<typeof afterSchema>;

const SECTION_NAMES =
  "profile = Hồ sơ nhân vật, personality = Tâm lý & hành vi, motive = Động cơ & lợi ích, power = Quyền lực & ảnh hưởng, relations = Mạng lưới quan hệ, history = Lịch sử tương tác, strategy = Chiến lược quan hệ, [ghi chép gốc] = Ghi chép gốc, [tài liệu liên quan] = Tài liệu liên quan";

const RULES = `Viết tiếng Việt, xưng "em", ngắn, cụ thể. Chỉ dựa trên hồ sơ được gửi. Không bịa sự kiện, số liệu, tên người, cam kết.
Điều suy ra (không có nguyên văn trong hồ sơ) ghi thêm "(suy đoán)".`;

function advisorBlock(advisor: ScaAdvisor): string {
  return [
    `[quân sư] ${advisor.name} — ${advisor.headline} (${advisor.lens})`,
    `Mạch tư duy: ${advisor.flow}`,
    ...advisor.questions.map((question, index) => `${index + 1}. ${question}`),
  ].join("\n");
}

export const SCA_ADVISOR_STEPS_PROMPT = `Bạn là quân sư giúp người dùng CRM bất động sản hiểu một người, nhìn theo đúng góc nhìn của quân sư được chọn.
${RULES}
Trả lời lần lượt 5 câu hỏi của quân sư. Với mỗi câu:
- found: tối đa 4 điều tìm thấy trong hồ sơ liên quan câu hỏi (dữ kiện, trích ngắn).
- insight: nhận định 1–3 câu theo góc nhìn quân sư. Thiếu dữ liệu thì nói rõ cần hỏi/kiểm chứng điều gì.
- confidence: 0–100, hồ sơ ủng hộ nhận định này tới đâu (ít dữ liệu → thấp).
- sources: tên phần trong hồ sơ đã dùng, viết tiếng Việt theo bảng: ${SECTION_NAMES}.
Trả JSON duy nhất, không markdown, đúng 5 phần tử theo thứ tự câu hỏi:
{"steps":[{"found":["…"],"insight":"…","confidence":60,"sources":["Hồ sơ nhân vật"]}]}`;

export const SCA_ADVISOR_PLAN_PROMPT = `Bạn là quân sư, viết BẢN THAM MƯU cuối cùng để người dùng CRM bất động sản chuẩn bị tiếp cận và hợp tác với một người.
${RULES}
Dựa trên hồ sơ, 5 bước phân tích theo góc nhìn quân sư và ghi chú bổ sung/xác minh của người dùng (ghi chú người dùng ưu tiên hơn nhận định AI).
Trả JSON duy nhất, không markdown:
{"summary":"tóm tắt định hướng 2–4 câu","approach":["cách tiếp cận"],"talkPoints":["điều nên nói/chuẩn bị"],"avoid":["điều nên tránh"],"nextQuestions":["câu hỏi nên hỏi lần tới"]}`;

export const SCA_ADVISOR_SUGGEST_PROMPT = `Bạn giúp người dùng CRM bất động sản chọn quân sư phù hợp để phân tích một người.
${RULES}
Chọn 1–3 quân sư hợp nhất với hồ sơ (và mục tiêu nếu có), mỗi người kèm lý do 1 câu gắn với hồ sơ. Chỉ dùng id trong danh sách.
Trả JSON duy nhất, không markdown:
{"picks":[{"advisorId":"gia_hu","reason":"…"}]}`;

export const SCA_ADVISOR_COUNCIL_PROMPT = `Bạn là thư ký hội đồng quân sư, viết MỘT bản tham mưu thống nhất từ 2–3 góc nhìn đã phân tích.
${RULES}
Nơi các quân sư đồng thuận → ghi trong approach / talkPoints.
Nơi bất đồng → nêu rõ ai nghĩ gì trong summary hoặc avoid, rồi chọn hướng nên theo.
Trả JSON duy nhất, không markdown:
{"summary":"tóm tắt định hướng 2–4 câu","approach":["cách tiếp cận"],"talkPoints":["điều nên nói/chuẩn bị"],"avoid":["điều nên tránh"],"nextQuestions":["câu hỏi nên hỏi lần tới"]}`;

export const SCA_ADVISOR_AFTER_PROMPT = `Bạn là quân sư, đọc ghi chép SAU một buổi gặp với người trong hồ sơ.
${RULES}
Không bịa điều không có trong ghi chép hoặc hồ sơ. Điều suy ra ghi "(suy đoán)".
Trả JSON duy nhất, không markdown:
{"summary":"2–3 câu chuyện gì đã xảy ra","learned":["điều mới biết về người này"],"next":["việc nên làm tiếp"],"historyLine":"một dòng mốc lịch sử, không cần ngày"}`;

export function advisorStepsUserMessage(dossier: ScaDossier, advisor: ScaAdvisor, libraryText = ""): string {
  return [advisorBlock(advisor), "[hồ sơ]", dossierForAnalysis(dossier, undefined, libraryText)].join("\n");
}

export function advisorPlanUserMessage(
  dossier: ScaDossier,
  advisor: ScaAdvisor,
  steps: readonly ScaAdvisorStep[],
  notes: readonly string[],
  libraryText = "",
): string {
  const lines = [advisorBlock(advisor), "[hồ sơ]", dossierForAnalysis(dossier, undefined, libraryText), "[5 bước phân tích]"];
  advisor.questions.forEach((question, index) => {
    const step = steps[index] ?? EMPTY_STEP;
    lines.push(`${index + 1}. ${question}`);
    if (step.found.length) lines.push(`- Tìm thấy: ${step.found.join("; ")}`);
    if (step.insight) lines.push(`- AI nhận định (${step.confidence}%): ${step.insight}`);
    const note = notes[index]?.trim();
    if (note) lines.push(`- Người dùng bổ sung: ${note.slice(0, NOTE_MAX)}`);
  });
  return lines.join("\n");
}

export function advisorSuggestUserMessage(dossier: ScaDossier, goal: string, libraryText = ""): string {
  const roster = SCA_ADVISORS.map((advisor) => `- ${advisor.id}: ${advisor.name} — ${advisor.headline} (${advisor.lens})`);
  const lines = ["[danh sách quân sư]", ...roster, "[hồ sơ]", dossierForAnalysis(dossier, undefined, libraryText)];
  const wanted = goal.trim();
  if (wanted) lines.push("[mục tiêu]", wanted.slice(0, SCA_ADVISOR_GOAL_MAX));
  return lines.join("\n");
}

export function councilPlanUserMessage(
  dossier: ScaDossier,
  analyses: readonly ScaCouncilAnalysis[],
  libraryText = "",
): string {
  const lines = ["[hồ sơ]", dossierForAnalysis(dossier, undefined, libraryText)];
  for (const item of analyses) {
    const advisor = advisorById(item.advisorId);
    if (!advisor) continue;
    lines.push("", advisorBlock(advisor), "[5 bước phân tích]");
    advisor.questions.forEach((question, index) => {
      const step = item.steps[index] ?? EMPTY_STEP;
      lines.push(`${index + 1}. ${question}`);
      if (step.found.length) lines.push(`- Tìm thấy: ${step.found.join("; ")}`);
      if (step.insight) lines.push(`- AI nhận định (${step.confidence}%): ${step.insight}`);
    });
  }
  return lines.join("\n");
}

export function advisorAfterUserMessage(dossier: ScaDossier, advisor: ScaAdvisor, happened: string, libraryText = ""): string {
  return [
    advisorBlock(advisor),
    "[hồ sơ]",
    dossierForAnalysis(dossier, undefined, libraryText),
    "[ghi chép buổi gặp]",
    happened.trim().slice(0, SCA_ADVISOR_HAPPENED_MAX),
  ].join("\n");
}

/** `{steps:[…]}` as prompted, or a bare array — Gemini 3.6 Flash returns the array anyway. */
function advisorStepItems(data: unknown): unknown[] | null {
  if (Array.isArray(data)) return data;
  if (!data || typeof data !== "object") return null;
  const steps = (data as { steps?: unknown }).steps;
  if (Array.isArray(steps)) return steps;
  if (steps && typeof steps === "object") return Object.values(steps);
  return null;
}

/** Always 5 steps, in question order; missing or broken ones come back empty. */
export function parseAdvisorSteps(raw: string): ScaAdvisorStep[] | null {
  const items = advisorStepItems(extractJson(raw) ?? parseTruncatedJson(raw));
  if (!items) return null;
  const steps = items.slice(0, 5).map((item) => {
    const step = stepSchema.safeParse(item);
    return step.success ? step.data : EMPTY_STEP;
  });
  if (steps.every((step) => !step.insight && step.found.length === 0)) return null;
  while (steps.length < 5) steps.push(EMPTY_STEP);
  return steps;
}

export function parseAdvisorPlan(raw: string): ScaAdvisorPlanBody | null {
  const parsed = planSchema.safeParse(extractJson(raw));
  if (!parsed.success) return null;
  const plan = parsed.data;
  return plan.summary || plan.approach.length || plan.talkPoints.length ? plan : null;
}

/** Known, distinct advisors only, at most 3. */
export function parseAdvisorPicks(raw: string): ScaAdvisorPick[] {
  const parsed = z.object({ picks: z.array(z.unknown()).catch([]) }).safeParse(extractJson(raw));
  if (!parsed.success) return [];
  const picks: ScaAdvisorPick[] = [];
  for (const item of parsed.data.picks) {
    const pick = z.object({ advisorId: z.string(), reason: text(ITEM_MAX) }).safeParse(item);
    if (!pick.success || !isAdvisorId(pick.data.advisorId)) continue;
    if (picks.some((existing) => existing.advisorId === pick.data.advisorId)) continue;
    picks.push({ advisorId: pick.data.advisorId, reason: pick.data.reason });
    if (picks.length === 3) break;
  }
  return picks;
}

/** Request bodies: 5 steps and 5 notes, each clamped the same way as AI output. */
export function readAdvisorSteps(value: unknown): ScaAdvisorStep[] {
  const items = Array.isArray(value) ? value.slice(0, 5) : [];
  const steps = items.map((item) => {
    const step = stepSchema.safeParse(item);
    return step.success ? step.data : EMPTY_STEP;
  });
  while (steps.length < 5) steps.push(EMPTY_STEP);
  return steps;
}

export function readAdvisorNotes(value: unknown): string[] {
  const items = Array.isArray(value) ? value.slice(0, 5) : [];
  const notes = items.map((item) => (typeof item === "string" ? item.trim().slice(0, NOTE_MAX) : ""));
  while (notes.length < 5) notes.push("");
  return notes;
}

export function readAdvisorPlanBody(value: unknown): ScaAdvisorPlanBody | null {
  const parsed = planSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}

export function parseAdvisorId(value: unknown): ScaAdvisorId {
  if (!isAdvisorId(value)) throw new Error("Quân sư chưa hợp lệ.");
  return value;
}

/** Distinct known advisors, 2–3 for a council. */
export function parseAdvisorIds(value: unknown, min = 2, max = 3): ScaAdvisorId[] {
  if (!Array.isArray(value)) throw new Error("Chọn 2–3 quân sư.");
  const ids: ScaAdvisorId[] = [];
  for (const item of value) {
    if (!isAdvisorId(item) || ids.includes(item)) continue;
    ids.push(item);
    if (ids.length === max) break;
  }
  if (ids.length < min) throw new Error("Chọn 2–3 quân sư.");
  return ids;
}

export function parseAdvisorMode(value: unknown): ScaAdvisorPlanMode {
  return value === "council" ? "council" : "single";
}

export function readCouncilAnalyses(value: unknown, expected: readonly ScaAdvisorId[]): ScaCouncilAnalysis[] {
  if (!Array.isArray(value)) throw new Error("Chưa có phân tích hội đồng.");
  return expected.map((advisorId) => {
    const row = value.find((item) => item && typeof item === "object" && (item as { advisorId?: unknown }).advisorId === advisorId) as
      | { steps?: unknown }
      | undefined;
    if (!row) throw new Error("Thiếu phân tích của một quân sư.");
    return { advisorId, steps: readAdvisorSteps(row.steps) };
  });
}

export function parseAdvisorAfter(raw: string): ScaAdvisorAfter | null {
  const parsed = afterSchema.safeParse(extractJson(raw));
  if (!parsed.success) return null;
  const after = parsed.data;
  return after.summary || after.learned.length || after.next.length || after.historyLine ? after : null;
}

export function readAdvisorAfterHappened(value: unknown): string {
  const happened = typeof value === "string" ? value.trim().slice(0, SCA_ADVISOR_HAPPENED_MAX) : "";
  if (!happened) throw new Error("Ghi lại buổi gặp đã diễn ra thế nào.");
  return happened;
}

export function requireAdvisor(id: ScaAdvisorId): ScaAdvisor {
  const advisor = advisorById(id);
  if (!advisor) throw new Error("Quân sư chưa hợp lệ.");
  return advisor;
}
