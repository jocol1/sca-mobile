import { z } from "npm:zod@4.4.3";
import { extractJson } from "./extractJson.ts";
import { dossierForAnalysis } from "./analyze.ts";
import type { ScaAdvisor } from "./advisors.ts";
import type { ScaAiAnalysis, ScaDossier } from "../types.ts";

const ITEM_MAX = 220;
const LIST_MAX = 5;
const OPENING_MAX = 400;

const text = (max: number) =>
  z
    .string()
    .trim()
    .catch("")
    .transform((value) => value.slice(0, max));
const list = z
  .array(text(ITEM_MAX))
  .catch([])
  .transform((items) => items.filter(Boolean).slice(0, LIST_MAX));

const briefSchema = z.object({
  opening: text(OPENING_MAX),
  talkPoints: list,
  avoid: list,
  questions: list,
});

export type ScaMeetingBrief = z.infer<typeof briefSchema>;

export const SCA_MEETING_BRIEF_PROMPT = `Bạn là trợ lý chuẩn bị MỘT buổi gặp cho người dùng CRM bất động sản. Viết tiếng Việt, xưng "em", ngắn, cụ thể.
Chỉ dựa trên hồ sơ, phong cách giao tiếp (DISC/VAKAD nếu có) và thông tin buổi gặp. Không bịa sự kiện, số liệu, cam kết.
Nếu có quân sư, soạn theo góc nhìn đó.
Trả JSON duy nhất, không markdown:
{"opening":"câu mở đầu 1–2 câu","talkPoints":["ý nên nói"],"avoid":["điều tránh"],"questions":["câu hỏi nên hỏi"]}`;

export function meetingBriefUserMessage(
  dossier: ScaDossier,
  meeting: { title: string; when: string; location: string },
  analysis: ScaAiAnalysis | null,
  libraryText = "",
  advisor?: ScaAdvisor | null,
): string {
  const lines = [
    dossierForAnalysis(dossier, undefined, libraryText),
    "[buổi gặp]",
    `Tiêu đề: ${meeting.title || "(không có)"}`,
    `Thời điểm: ${meeting.when || "(không rõ)"}`,
    `Địa điểm: ${meeting.location || "(chưa có)"}`,
  ];
  if (advisor) {
    lines.push(`[quân sư] ${advisor.name} — ${advisor.headline} (${advisor.lens})`, `Mạch tư duy: ${advisor.flow}`);
  }
  const counsel = analysis?.counsel;
  if (counsel?.summary) lines.push("[tư vấn đã lưu]", counsel.summary);
  if (counsel?.avoid.length) lines.push("Tránh (đã lưu):", counsel.avoid.join("; "));
  if (counsel?.nextQuestions.length) lines.push("Câu hỏi (đã lưu):", counsel.nextQuestions.join("; "));
  return lines.join("\n");
}

export function parseMeetingBrief(raw: string): ScaMeetingBrief | null {
  const parsed = briefSchema.safeParse(extractJson(raw));
  return parsed.success ? parsed.data : null;
}
