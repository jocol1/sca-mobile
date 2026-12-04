/** What a message to the SCA assistant asks for, guessed from its wording (no AI call). */
export const SCA_INTENTS = ["search", "add", "opportunity"] as const;
export type ScaIntent = (typeof SCA_INTENTS)[number];

const ADD_START = /^(thêm|lưu|ghi lại|ghi nhận|ghi|tạo|nhập)\b/;
const PHONE = /(?:\+?84|0)\d[\d\s.-]{7,12}\d/;
const OPPORTUNITY = [
  /cơ hội/,
  /\bmuốn (làm|hợp tác|đầu tư|mở|tìm người|bán|mua|phát triển|kết nối)/,
  /\bcần (người|ai|tìm ai|đối tác|nhà đầu tư|hỗ trợ)/,
  /\bai (có thể|giúp|hỗ trợ|phù hợp|hợp để|nên gặp|kết nối)/,
  /giới thiệu (tôi|mình|em|anh|chị)\b/,
  /\bnên (gặp|nhờ|liên hệ|tiếp cận) ai\b/,
  /hợp tác/,
];
/** Questions about the last suggestions ("why him?", "anyone else?"). */
const FOLLOW_UP = /(tại sao|vì sao|sao lại|lý do|còn ai|ai khác|thêm ai|người (này|đó|kia)|(anh|chị|ông|bà|cô|chú) ấy|như thế nào|thế nào)/;

/**
 * Long or multi-line notes, notes with a phone number and a name, or "thêm/lưu/ghi…" → add a contact.
 * Needs, cooperation and "who could help…" → opportunity; so do follow-ups right after an opportunity answer.
 * Everything else (a name, a place, a company, a phone) → quick search.
 */
export function detectIntent(raw: string, previous: ScaIntent | null = null): ScaIntent {
  const text = raw.normalize("NFC").trim().toLowerCase();
  if (!text) return "search";
  const words = text.split(/\s+/).length;
  const lines = text.split(/\n+/).filter((line) => line.trim()).length;
  const question = /\?\s*$/.test(text) || /^(ai|có ai|ở đâu|tìm)\b/.test(text);

  if (ADD_START.test(text) && !question) return "add";
  if (lines >= 2 || text.length > 180) return "add";
  if (PHONE.test(text) && words >= 6 && !question) return "add";

  if (previous === "opportunity" && FOLLOW_UP.test(text)) return "opportunity";
  if (OPPORTUNITY.some((pattern) => pattern.test(text))) return "opportunity";
  return "search";
}
