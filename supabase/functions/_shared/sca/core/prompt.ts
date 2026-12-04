import { fieldsForPrompt, scaFieldCatalog } from "./fieldGuide.ts";
import type { ScaFieldKey } from "../types.ts";

export type ScaExtractContext = {
  /** From scaToday(), so "hôm qua", "thứ 6 tới" turn into real dates. */
  today: string;
  /** The person on screen (form being edited, unsaved edits included); absent for a new person. */
  existing?: readonly { key: ScaFieldKey; value: string; kind?: string }[] | null;
  /** Names already in Smart Contact; the model should copy them when the note is the same person. */
  knownPeople?: readonly string[] | null;
};

/**
 * Note → dossier fields. The model first takes what the note says, then reasons the analysis
 * fields out of behaviour (marked hypothesis, with the words it read them from), and walks the
 * whole field list so nothing is missed.
 */
export function scaExtractPrompt(context: ScaExtractContext): string {
  const existing = context.existing ? fieldsForPrompt(context.existing) : [];
  const existingBlock = existing.length
    ? `
HỒ SƠ HIỆN CÓ của người này (người dùng đang mở). "Anh/chị/ông/bà ấy", "họ" trong đoạn là người này.
Chỉ trả về điều MỚI hoặc BỔ SUNG so với hồ sơ. Không lặp lại ý đã có. Không đổi alias/full_name đã có.
${existing.join("\n")}
`
    : "";
  const known = (context.knownPeople ?? []).map((line) => line.trim()).filter(Boolean).slice(0, 50);
  const knownBlock = known.length
    ? `
NGƯỜI ĐÃ CÓ trong Smart Contact. Nếu đoạn nhắc đúng một người này, ghi value đúng tên dưới đây (không thêm chức danh vào cùng value). Người này vào mạng lưới (approver, trusted, mentioned…), không phải chủ hồ sơ.
${known.map((line) => `- ${line}`).join("\n")}
`
    : "";

  return `Bạn là trợ lý phân tích con người cho người làm bất động sản. Đọc MỘT ghi chú về MỘT người rồi điền hồ sơ của người đó thành các trường JSON.
Hôm nay: ${context.today}.
${existingBlock}${knownBlock}
CÁCH LÀM
1. Xác định chủ hồ sơ: người đang được nói tới. Người khác vào mạng lưới quan hệ, influenced_by hoặc mentioned.
2. TÁCH điều đoạn nói thẳng → kind "fact". Nhận xét của người viết có trong đoạn → kind "observation".
3. PHÂN TÍCH: với từng trường [được suy luận], suy từ hành vi, lời nói, cách họ phản ứng, bối cảnh trong đoạn → kind "hypothesis".
   Ô Tâm lý (personality, decision_style, on_opportunity, on_pressure, on_conflict, relationship_style): đoạn phân tích 3–5 câu có căn cứ, không chỉ vài cụm từ.
   psych_shift: các lần mình liên hệ (gặp, gọi, nhắn), không lấy sự kiện đời sống/tin tức của họ.
   life_event: mốc sự kiện đời/sự nghiệp của họ (bổ nhiệm, hội nghị, tin tức…). Mỗi mốc một phần tử, value "Ngày: dd/mm/yyyy" rồi xuống dòng ghi việc. Chỉ khi đoạn nói. Không ghi lần mình liên hệ (ghi interaction).
   communication: 2 dòng DISC/VAKAD rồi đoạn phân tích vì sao và nên giao tiếp thế nào.
   Ô khác: kết luận cụ thể 1–2 câu, không chung chung kiểu "người có năng lực". Không có căn cứ thì bỏ trường đó.
   Ví dụ: "hay hỏi số liệu, phải xin ý chủ tịch" → decision_style nêu rõ vì sao họ cần số liệu và không tự chốt.
4. Trường [chỉ khi đoạn nói] không bao giờ suy ra: không bịa tên người, chức vụ, công ty, số điện thoại, ngày.
5. Ngày tương đối ("hôm qua", "sáng nay", "thứ 6 tuần sau") đổi theo hôm nay thành ngày cụ thể.
6. Trước khi trả lời, rà lần lượt TỪNG trường trong danh mục, hỏi "đoạn có nói hoặc cho suy ra điều này không?" để không sót.

NHẬN DIỆN TÊN
alias (bí danh, biệt danh, tên hay gọi) là trường 1. full_name (họ tên / tên pháp lý) là trường 2. Không bắt buộc đủ cả hai. Có alias hoặc full_name là đủ.
Đoạn chỉ có tên hay gọi thì ghi alias, đừng bịa full_name.

DANH MỤC TRƯỜNG (chỉ dùng các key này)
${scaFieldCatalog()}

MỖI PHẦN TỬ
- key, value (tiếng Việt, cụ thể), kind (fact | observation | hypothesis)
- excerpt: trích ngắn nguyên văn từ đoạn làm căn cứ (với hypothesis là câu cho thấy điều suy ra)
- Trường [lặp được]: mỗi người / mỗi mốc là một phần tử riêng, lặp key.

Trả về JSON duy nhất, không markdown:
{"fields":[{"key":"alias","value":"","kind":"fact","excerpt":""}]}
Bỏ key không có dữ liệu.`;
}

const VN_ZONE = { timeZone: "Asia/Ho_Chi_Minh" } as const;

/** Today in Vietnam as dd/mm/yyyy, the date format of dated entries. */
export function scaTodayDate(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-GB", { ...VN_ZONE, day: "2-digit", month: "2-digit", year: "numeric" }).format(now);
}

/** Today in Vietnam, weekday included so "thứ 6 tuần sau" resolves: "Thứ Năm, 22/10/2026". */
export function scaToday(now: Date = new Date()): string {
  const weekday = new Intl.DateTimeFormat("vi-VN", { ...VN_ZONE, weekday: "long" }).format(now);
  return `${weekday.charAt(0).toUpperCase()}${weekday.slice(1)}, ${scaTodayDate(now)}`;
}
