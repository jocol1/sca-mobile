import { extractJson } from "./extractJson.ts";
import { splitMention } from "./networkNotes.ts";

/**
 * "Người được nhắc" entries are whole sentences. AI reads each one and returns the person's short name, their position
 * (chức vụ) and the rest rewritten as a readable note; anything it gets wrong falls back to splitting at the first colon.
 */
export const MENTION_SPLIT_MAX = 20;
const NAME_MAX = 80;
const NOTE_MAX = 600;
const TITLE_MAX = 100;
const INFO_MAX = 100;

/** company / sector / phone: only what the sentence says, for the "Thông tin" fields of that person. */
export type MentionParts = { name: string; title: string; company: string; sector: string; phone: string; note: string };

export const SCA_MENTION_SPLIT_PROMPT = `Mỗi mục dưới đây là một câu ghi chú về MỘT người được nhắc trong hồ sơ một liên hệ.
Chỉ ghi điều câu thực sự nói; không đoán, không suy diễn thêm.
Người đó thường là người có chức vụ / mô tả đứng sau dấu hai chấm. Nếu trước tên có "X giới thiệu", "nhờ X", "qua X"… thì X chỉ là người giới thiệu: KHÔNG lấy X làm tên, hãy đưa vào note.
Với từng mục, tách thành:
- name: tên của chính người đó (hoặc cách gọi ngắn nhất nếu không có tên, vd. "Cháu ruột ông Tuấn"). Tối đa 6 từ, không kèm chức vụ.
- title: chức vụ hoặc vai trò chính của người đó, ngắn gọn (tối đa 12 từ). Rỗng nếu câu không nói.
- company: cơ quan / tổ chức / doanh nghiệp nơi người đó làm việc, chép đúng tên đã có trong câu (vd. chức vụ "Bí thư Đảng ủy phường Diên Hồng" → "Đảng ủy phường Diên Hồng"). Không suy ra cơ quan khác, không thêm. Rỗng nếu câu không nói.
- sector: lĩnh vực của người đó, 1–3 từ (vd. "Pháp lý", "Giáo dục", "Bất động sản"). Rỗng nếu không rõ.
- phone: số điện thoại, chỉ khi câu ghi số; giữ nguyên số. Rỗng nếu không có.
- note: phần còn lại viết thành một hai câu rõ ràng, giữ đủ ý: ai giới thiệu, quen biết ai, phụ trách gì. Không bịa. Rỗng nếu câu chỉ có tên.
Ví dụ:
"Luật sư Đông giới thiệu Nguyễn Toàn Thắng: Giám đốc Sở Tài nguyên và Môi trường, lãnh đạo quận 7" →
{"name":"Nguyễn Toàn Thắng","title":"Giám đốc Sở Tài nguyên và Môi trường","company":"Sở Tài nguyên và Môi trường","sector":"Tài nguyên môi trường","phone":"","note":"Do Luật sư Đông giới thiệu. Có quen lãnh đạo quận 7."}
"Cháu ruột ông Lê Minh Tuấn: Hiệu trưởng Trường Nam Sài Gòn" →
{"name":"Cháu ruột ông Lê Minh Tuấn","title":"Hiệu trưởng","company":"Trường Nam Sài Gòn","sector":"Giáo dục","phone":"","note":""}
Giữ đúng thứ tự và đúng số mục.
JSON duy nhất, không markdown: {"items":[{"name":"","title":"","company":"","sector":"","phone":"","note":""}]}`;

export function mentionSplitUserMessage(texts: readonly string[]): string {
  return texts.map((text, index) => `${index + 1}. ${text.replace(/\s+/g, " ").trim()}`).join("\n");
}

/** One result per input text, in order; a missing or empty answer becomes the colon split of that text. */
export function parseMentionSplit(raw: string, texts: readonly string[]): MentionParts[] {
  const json = extractJson(raw) as { items?: unknown } | null;
  const items = json && typeof json === "object" && Array.isArray(json.items) ? (json.items as { name?: unknown; title?: unknown; company?: unknown; sector?: unknown; phone?: unknown; note?: unknown }[]) : [];
  return texts.map((text, index) => {
    const item = items[index];
    const name = typeof item?.name === "string" ? item.name.replace(/\s+/g, " ").trim().slice(0, NAME_MAX) : "";
    const title = typeof item?.title === "string" ? item.title.replace(/\s+/g, " ").trim().slice(0, TITLE_MAX) : "";
    const info = (value: unknown, max = INFO_MAX) => (typeof value === "string" ? value.replace(/\s+/g, " ").trim().slice(0, max) : "");
    const note = typeof item?.note === "string" ? item.note.replace(/\s+/g, " ").trim().slice(0, NOTE_MAX) : "";
    if (name) return { name, title, company: info(item?.company), sector: info(item?.sector, 60), phone: info(item?.phone, 30), note };
    const fallback = splitMention(text);
    return { name: fallback.name, title: "", company: "", sector: "", phone: "", note: fallback.detail };
  });
}
