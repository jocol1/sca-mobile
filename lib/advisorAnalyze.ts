import { advisorById, type ScaAdvisor, type ScaAdvisorId } from "./advisors";
import { summarizeDossier } from "./chatAi";
import type { ScaDossier, ScaSavedField } from "./types";

export type AdvisorStepAnswer = {
  question: string;
  answer: string;
};

/** Prompt cho AI phân tích theo đúng quân sư đã chọn (giống CRM). */
export function buildAdvisorAnalyzePrompt(dossier: ScaDossier, advisorId: ScaAdvisorId): string {
  const advisor = advisorById(advisorId);
  if (!advisor) throw new Error("Không tìm thấy quân sư.");
  return [
    `Bạn là quân sư ${advisor.name} — ${advisor.headline} (${advisor.lens}).`,
    `Mạch tư duy: ${advisor.flow}`,
    "Trả lời tiếng Việt, ngắn, cụ thể, chỉ dựa trên hồ sơ. Không bịa số liệu/tên người.",
    "Trả JSON:",
    '{"answers":["...","...","...","...","..."],"counsel_situation":"...","counsel_move":"...","counsel_avoid":"...","counsel_ask":"..."}',
    "answers: đúng 5 câu trả lời theo đúng thứ tự 5 câu hỏi bên dưới.",
    "",
    "Hồ sơ:",
    summarizeDossier(dossier),
    "",
    "5 câu hỏi:",
    ...advisor.questions.map((q, i) => `${i + 1}. ${q}`),
  ].join("\n");
}

export function parseAdvisorAnalyzeJson(
  raw: string,
  advisor: ScaAdvisor,
): { steps: AdvisorStepAnswer[]; fields: ScaSavedField[] } {
  const cleaned = raw.trim().replace(/^```json\s*/i, "").replace(/```$/i, "").trim();
  let parsed: Record<string, unknown> = {};
  try {
    parsed = JSON.parse(cleaned) as Record<string, unknown>;
  } catch {
    const match = cleaned.match(/\{[\s\S]*\}/);
    if (match) {
      try {
        parsed = JSON.parse(match[0]) as Record<string, unknown>;
      } catch {
        parsed = {};
      }
    }
  }
  const answers = Array.isArray(parsed.answers) ? parsed.answers.map((a) => String(a ?? "").trim()) : [];
  const steps = advisor.questions.map((question, i) => ({
    question,
    answer: answers[i] || "",
  }));
  const field = (key: string, value: unknown): ScaSavedField | null => {
    const v = String(value ?? "").trim();
    if (!v) return null;
    return { key, value: v.slice(0, 500), kind: "hypothesis", excerpt: advisor.name };
  };
  const fields = [
    field("counsel_situation", parsed.counsel_situation),
    field("counsel_move", parsed.counsel_move),
    field("counsel_avoid", parsed.counsel_avoid),
    field("counsel_ask", parsed.counsel_ask),
    field("counsel", `${advisor.name}: ${advisor.headline}`),
  ].filter(Boolean) as ScaSavedField[];
  return { steps, fields };
}

export const ANALYSIS_SCOPE_TABS = [
  { id: "personality", label: "Tâm lý & hành vi" },
  { id: "motive", label: "Động cơ & lợi ích" },
  { id: "relations", label: "Mạng lưới quan hệ" },
  { id: "strategy", label: "Chiến lược quan hệ" },
  { id: "counsel", label: "AI Quân Sư" },
] as const;
