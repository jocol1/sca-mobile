import { fieldValue, TAB_KEYS } from "./tabFields";
import type { ScaDossier, ScaDraftField, ScaSavedField } from "./types";

export type ChatProposal = {
  id: string;
  kind: "field";
  dossierId: string;
  dossierName: string;
  field: ScaSavedField;
};

export type ChatAiReply = {
  answer: string;
  proposals: ChatProposal[];
};

/** Tóm tắt hồ sơ để Chat AI trả lời nhanh không cần edge function riêng. */
export function summarizeDossier(d: ScaDossier): string {
  const lines: string[] = [`# ${d.displayName}`];
  const basics = ["title", "company", "phone", "email", "alias", "full_name"]
    .map((k) => {
      const v = fieldValue(d, k);
      return v ? `- ${k}: ${v}` : null;
    })
    .filter((line): line is string => line != null);
  if (basics.length) lines.push("Hồ sơ:", ...basics);
  for (const key of TAB_KEYS.counsel) {
    const v = fieldValue(d, key);
    if (v) lines.push(`- ${key}: ${v}`);
  }
  for (const key of ["strategy", "trust_building", "opportunity", "counsel"]) {
    const v = fieldValue(d, key);
    if (v) lines.push(`- ${key}: ${v}`);
  }
  return lines.join("\n");
}

export function buildCounselAnswer(d: ScaDossier, question: string): string {
  const sit = fieldValue(d, "counsel_situation");
  const move = fieldValue(d, "counsel_move");
  const avoid = fieldValue(d, "counsel_avoid");
  const ask = fieldValue(d, "counsel_ask");
  const parts = [
    `Về **${d.displayName}** (trả lời từ hồ sơ hiện có):`,
    sit ? `Tình hình: ${sit}` : null,
    move ? `Nên: ${move}` : null,
    avoid ? `Tránh: ${avoid}` : null,
    ask ? `Câu hỏi gợi ý: ${ask}` : null,
    !sit && !move && !avoid && !ask
      ? "Chưa có Quân sư trên hồ sơ. Dán ghi chú buổi gặp để AI đề xuất field (proposal card)."
      : null,
    question.trim() ? `\nCâu hỏi của bạn: ${question.trim()}` : null,
  ].filter(Boolean);
  return parts.join("\n");
}

export function draftsToProposals(
  dossier: ScaDossier,
  drafts: ScaDraftField[],
): ChatProposal[] {
  return drafts
    .filter((f) => f.value.trim())
    .map((f, i) => ({
      id: `${dossier.id}-${f.key}-${i}`,
      kind: "field" as const,
      dossierId: dossier.id,
      dossierName: dossier.displayName,
      field: { key: f.key, value: f.value.trim(), kind: f.kind, excerpt: f.excerpt },
    }));
}

/** Heuristic: câu hỏi kiểu “chuẩn bị / nên hỏi / quân sư” → trả lời từ counsel. */
export function looksLikeCounselAsk(text: string): boolean {
  return /(chuẩn bị|quan sư|quân sư|nên hỏi|gặp|prep|counsel|chiến lược|nên làm)/i.test(text);
}
