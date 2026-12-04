import { SCA_FIELD_TAB, SCA_PSYCH_ORDER, SCA_QUIET_KEYS, SCA_RETIRED_KEYS, SCA_REVIEW_TABS } from "../constants.ts";
import { SCA_FIELD_SUGGESTIONS } from "../fieldSuggestions.ts";
import { SCA_FIELD_KEYS, type ScaFieldKey, type ScaTabId } from "../types.ts";
import { MOTIVE_PYRAMID_TAGS, storedMotiveLabel } from "./motiveNeeds.ts";
import { portraitLine, readPortrait } from "./portrait.ts";

/**
 * What each field means to the AI. One place for both prompts (tách trường, AI phân tích);
 * a Record so a new key without a meaning fails typecheck.
 * infer = AI may reason it out of behaviour in the note (saved as "hypothesis");
 * false = only what the note says (names, numbers, dates, people).
 * repeat = one item per value (several people, several history entries).
 */
export type ScaFieldGuide = { meaning: string; infer: boolean; repeat?: boolean };

export const SCA_FIELD_GUIDE: Record<ScaFieldKey, ScaFieldGuide> = {
  alias: { meaning: "Bí danh: tên hay gọi, biệt danh, cách người viết gọi họ (vd \"anh Hùng\", \"chị Ba\"). Trường 1", infer: false },
  full_name: { meaning: "Tên thật: họ tên đầy đủ / tên pháp lý / tên khai sinh. Trường 2. Chỉ ghi khi đoạn có họ tên, không tự ghép", infer: false },
  phone: { meaning: "Điện thoại: số điện thoại, giữ nguyên số", infer: false },
  birth_date: {
    meaning: "Ngày sinh: ngày/tháng/năm hoặc chỉ năm nếu đoạn chỉ có năm (vd 12/03/1975, 1975). Chỉ ghi khi đoạn có, không đoán tuổi",
    infer: false,
  },
  company: { meaning: "Công ty: tổ chức, doanh nghiệp, cơ quan, dự án họ thuộc về", infer: false },
  title: { meaning: "Chức vụ: chức danh (GĐ, PGĐ, trưởng phòng, chủ tịch, môi giới…)", infer: false },
  sector: { meaning: "Mảng: ngành, lĩnh vực họ làm (BĐS, xây dựng, ngân hàng, pháp lý…)", infer: false },
  hometown: { meaning: "Quê quán: quê gốc, nơi sinh, nơi lớn lên hoặc nơi ở (tỉnh / thành / huyện, vd. Quảng Ngãi, Bạc Liêu)", infer: false },
  position: { meaning: "Vị thế: chỗ đứng của họ trong tổ chức, ngành, cộng đồng (nắm thực quyền, người của ai, mới lên…)", infer: true },
  capability: { meaning: "Năng lực: giỏi việc gì, làm được gì, nguồn lực có trong tay", infer: true },
  experience: { meaning: "Kinh nghiệm: quá trình làm việc, nơi từng làm, dự án từng tham gia", infer: false },
  achievement: { meaning: "Thành tựu: kết quả, dự án, thương vụ nổi bật đã làm được", infer: false },
  personal_note: { meaning: "Ghi chú cá nhân: gia đình, sở thích, sức khỏe, thói quen, ngày đặc biệt", infer: false },
  portrait: {
    meaning: "Nhận diện: vai trò điển hình (Quân sư, Minh chủ…) và nhân vật giống nhất (Gia Cát Lượng…). JSON, không viết tự do",
    infer: true,
  },
  personality: { meaning: "Tính cách nổi bật: đoạn phân tích chân dung tính cách, vì sao ra kết luận đó", infer: true },
  temperament: { meaning: "Khí chất: cảm giác và năng lượng họ toát ra khi tiếp xúc", infer: true },
  values: { meaning: "Giá trị sống: điều họ coi trọng trong cuộc sống và công việc", infer: true },
  thinking: { meaning: "Tư duy: cách họ thường tiếp cận vấn đề", infer: true },
  communication: {
    meaning:
      "Phong cách giao tiếp: chấm DISC và VAKAD (0–100 mỗi chữ) rồi đoạn phân tích vì sao và nên giao tiếp với họ thế nào. DISC = hành vi: D thẳng, nhanh, muốn kết quả; I cởi mở, nhiệt tình, thích kết nối; C chi tiết, chính xác, cần dữ liệu; S điềm đạm, lắng nghe, cần an toàn. VAKAD = kênh tiếp nhận: V hình/sơ đồ; A nghe/nói; K trải nghiệm/gặp mặt; AD số liệu, lập luận, văn bản. Value đúng dạng:\nDISC: D 70 · I 30 · C 60 · S 20\nVAKAD: V 40 · A 30 · K 20 · AD 80\nRồi 3–5 câu: vì sao chấm vậy, họ tiếp nhận thông tin thế nào, nên nói chuyện kiểu nào (kênh, giọng, nên/không nên). Ví dụ \"hay hỏi số liệu, đọc kỹ hợp đồng\" → C và AD cao, gửi văn bản trước khi gặp",
    infer: true,
  },
  decision_style: { meaning: "Cách ra quyết định: đoạn phân tích họ dựa vào gì để quyết (số liệu, cảm tính, xin ý cấp trên…)", infer: true },
  action_style: { meaning: "Phong cách hành động: sau khi quyết, họ làm nhanh hay chậm, tự làm hay giao việc", infer: true },
  driver: { meaning: "Động lực thúc đẩy: điều khiến họ nỗ lực hoặc hứng thú nhất", infer: true },
  priority: {
    meaning: "Mối quan tâm ưu tiên: điều họ đang đặc biệt quan tâm ở thời điểm này; mỗi giai đoạn một phần tử, có ngày thì dòng đầu \"Ngày: dd/mm/yyyy\"",
    infer: true,
    repeat: true,
  },
  relationship_style: { meaning: "Hành vi trong quan hệ: đoạn phân tích họ đối xử với người khác thế nào (giữ lời hứa, hỗ trợ, chủ động kết nối, giữ khoảng cách…)", infer: true },
  motive: {
    meaning:
      `Nhu cầu kim tự tháp (Động cơ & lợi ích): 2–6 nhãn đúng chữ, cách nhau bằng dấu phẩy, chọn trong ${MOTIVE_PYRAMID_TAGS.map(storedMotiveLabel).join(", ")}. Không viết đoạn văn`,
    infer: true,
  },
  benefit: { meaning: "Ghi chú 1 câu vì sao những nhu cầu trên (suy đoán), hoặc để trống", infer: true },
  power_source: { meaning: "Quyền lực đến từ đâu: chức vụ, vốn, quan hệ, chuyên môn, thông tin", infer: true },
  influenced_by: { meaning: "Ai ảnh hưởng đến họ: tên người và ảnh hưởng thế nào", infer: false, repeat: true },
  influences: { meaning: "Ai chịu ảnh hưởng từ họ: người làm theo, phụ thuộc vào họ. Mỗi phần tử một người, dạng \"Tên - họ là ai, điều đã biết\" (tên trước dấu gạch, không nhét 2 người vào 1 phần tử)", infer: false, repeat: true },
  above: { meaning: "Ai đứng trên (cũ, ghi vào approver)", infer: false, repeat: true },
  approver: { meaning: "Ai có quyền quyết định đối với họ (sếp, chủ tịch, người duyệt). Mỗi phần tử một người, dạng \"Tên - họ là ai, điều đã biết\" (tên trước dấu gạch, không nhét 2 người vào 1 phần tử)", infer: false, repeat: true },
  respected: { meaning: "Ai khiến họ thực sự kính trọng. Mỗi phần tử một người, dạng \"Tên - họ là ai, điều đã biết\" (tên trước dấu gạch, không nhét 2 người vào 1 phần tử)", infer: false, repeat: true },
  advisor: { meaning: "Ai tác động được: người có thể tác động, thuyết phục họ thay đổi quan điểm. Mỗi phần tử một người, dạng \"Tên - họ là ai, điều đã biết\" (tên trước dấu gạch, không nhét 2 người vào 1 phần tử)", infer: false, repeat: true },
  aligned: { meaning: "Ai đang có lợi ích gắn chặt với họ. Mỗi phần tử một người, dạng \"Tên - họ là ai, điều đã biết\" (tên trước dấu gạch, không nhét 2 người vào 1 phần tử)", infer: false, repeat: true },
  introducer: { meaning: "Ai có thể đứng ra giới thiệu hoặc kết nối với họ. Mỗi phần tử một người, dạng \"Tên - họ là ai, điều đã biết\" (tên trước dấu gạch, không nhét 2 người vào 1 phần tử)", infer: false, repeat: true },
  rival: { meaning: "Ai có xung đột lợi ích: người có lợi ích đối lập, cạnh tranh hoặc bất đồng với họ. Mỗi phần tử một người, dạng \"Tên - họ là ai, điều đã biết\" (tên trước dấu gạch, không nhét 2 người vào 1 phần tử)", infer: false, repeat: true },
  trusted: { meaning: "Người họ tin cậy: người họ tin tưởng nhất, nghe lời, giao việc quan trọng. Mỗi phần tử một người, dạng \"Tên - họ là ai, điều đã biết\" (tên trước dấu gạch, không nhét 2 người vào 1 phần tử)", infer: false, repeat: true },
  partner: { meaning: "Đối tác (cũ, ghi vào mentioned)", infer: false, repeat: true },
  mentioned: { meaning: "Người được nhắc: người khác có trong đoạn nhưng không rõ vai trò ở trên. Mỗi phần tử một người, mỗi dòng một người, dạng \"Tên - họ là ai\"", infer: false, repeat: true },
  link: { meaning: "Người quanh hồ sơ (cũ, ghi vào mentioned)", infer: false, repeat: true },
  strength: { meaning: "Điểm mạnh khi làm việc với họ", infer: true },
  risk: { meaning: "Rủi ro: điều cần dè chừng khi làm việc với họ", infer: true },
  on_opportunity: { meaning: "Phản ứng trước lợi ích: đoạn phân tích khi có cơ hội hấp dẫn họ thực sự làm gì", infer: true },
  on_conflict: { meaning: "Phản ứng khi bất đồng: đoạn phân tích khi bị phản đối họ xử lý thế nào", infer: true },
  on_pressure: { meaning: "Phản ứng trước rủi ro: đoạn phân tích khi có nguy cơ mất mát họ hành động thế nào", infer: true },
  psych_shift: {
    meaning:
      "Xu hướng quan hệ: các lần MÌNH liên hệ với người này (gặp, gọi, nhắn, email). Mỗi lần một dòng ~YYYY-MM-DD|new|none|start|mình đã làm gì. Ngày lấy từ lịch sử tương tác (interaction). Không lấy sự kiện đời sống / tin tức / bổ nhiệm / lịch của họ",
    infer: true,
  },
  interaction: {
    meaning: "Mốc lịch sử: mỗi lần gặp, gọi, lời hứa, hạn hẹn là một phần tử; có ngày thì dòng đầu \"Ngày: dd/mm/yyyy\" rồi xuống dòng ghi việc",
    infer: false,
    repeat: true,
  },
  life_event: {
    meaning:
      "Mốc sự kiện của họ: việc trong đời/sự nghiệp (bổ nhiệm, hội nghị, tin tức, cột mốc). Mỗi phần tử một mốc; có ngày thì dòng đầu \"Ngày: dd/mm/yyyy\" rồi xuống dòng ghi việc. Không phải lần mình liên hệ (ghi vào interaction)",
    infer: false,
    repeat: true,
  },
  commitment: { meaning: "Cam kết (cũ, ghi vào interaction)", infer: false, repeat: true },
  deadline: { meaning: "Hạn (cũ, ghi vào interaction)", infer: false, repeat: true },
  strategy: { meaning: "Cách tiếp cận: nên tiếp cận họ thế nào, qua kênh nào, nói gì", infer: true },
  trust_building: { meaning: "Xây dựng niềm tin: việc nên làm để họ tin mình hơn", infer: true },
  opportunity: { meaning: "Cơ hội hợp tác: việc có thể cùng làm, nhu cầu của họ mình đáp ứng được", infer: true },
  counsel: { meaning: "Bước tiếp theo, câu hỏi lần sau: việc cần làm tiếp và điều nên hỏi lần gặp tới", infer: true },
};

const TAB_NAME: Record<ScaTabId, string> = {
  profile: "1 Hồ sơ nhân vật",
  personality: "2 Tâm lý & hành vi",
  motive: "3 Động cơ & lợi ích",
  relations: "4 Mạng lưới quan hệ",
  history: "5 Lịch sử tương tác",
  strategy: "6 Chiến lược quan hệ",
  counsel: "7 AI Quân Sư",
  library: "8 Tài liệu liên quan",
};

/** Keys the AI fills from a note: everything except retired keys and "above" (now approver). */
export const SCA_EXTRACT_KEYS: ScaFieldKey[] = SCA_FIELD_KEYS.filter((key) => !SCA_RETIRED_KEYS.has(key) && !SCA_QUIET_KEYS.has(key) && key !== "above" && key !== "portrait");

/** Filled fields grouped by tab, as the model reads a dossier. Guesses carry "(suy đoán)". */
export function fieldsForPrompt(fields: readonly { key: ScaFieldKey; value: string; kind?: string }[]): string[] {
  const lines: string[] = [];
  for (const tab of SCA_REVIEW_TABS) {
    const rows = fields.filter((field) => field.value.trim() && SCA_FIELD_TAB[field.key] === tab);
    if (rows.length === 0) continue;
    lines.push(`[${tab}]`);
    for (const field of rows) {
      if (field.key === "portrait") {
        const line = portraitLine(readPortrait(field.value));
        if (line) lines.push(`- portrait: ${line}`);
        continue;
      }
      lines.push(`- ${field.key}${field.kind === "hypothesis" ? " (suy đoán)" : ""}: ${field.value.trim()}`);
    }
  }
  return lines;
}

/** Psych questions that need a written analysis (communication has DISC/VAKAD; psych_shift is contact dates). */
const PSYCH_PROSE = new Set<ScaFieldKey>(SCA_PSYCH_ORDER.filter((key) => key !== "communication" && key !== "psych_shift"));

function catalogHint(key: ScaFieldKey): string {
  const options = SCA_FIELD_SUGGESTIONS[key];
  if (key === "communication") {
    return " Sau 2 dòng điểm, bắt buộc có đoạn phân tích: vì sao chấm vậy và nên giao tiếp với họ kiểu nào.";
  }
  if (key === "psych_shift") {
    return " Mỗi lần mình liên hệ một dòng ~YYYY-MM-DD|trạng thái|hợp tác|xu hướng|gặp/gọi/nhắn gì. Không lấy mốc sự kiện của họ.";
  }
  if (key === "life_event") {
    return " Mỗi mốc một proposal; dòng đầu \"Ngày: dd/mm/yyyy\" rồi xuống dòng ghi việc. Không phải lần mình liên hệ.";
  }
  if (PSYCH_PROSE.has(key)) {
    const tags = options?.length ? ` Có thể dùng các cụm ${options.join("; ")} như nhãn trong câu.` : "";
    return ` Viết đoạn phân tích 3–5 câu: nêu đặc điểm rồi vì sao (căn cứ hồ sơ/tài liệu), không chỉ liệt kê vài cụm từ.${tags}`;
  }
  if (!options?.length) return "";
  return ` Ưu tiên dùng đúng các cụm (nối bằng "; "): ${options.join("; ")}; có thể thêm chi tiết riêng.`;
}

/** The field list as the model reads it, grouped by tab in reading order. */
export function scaFieldCatalog(keys: readonly ScaFieldKey[] = SCA_EXTRACT_KEYS): string {
  const wanted = new Set(keys);
  const lines: string[] = [];
  for (const tab of SCA_REVIEW_TABS) {
    const rows = SCA_FIELD_KEYS.filter((key) => wanted.has(key) && SCA_FIELD_TAB[key] === tab);
    if (rows.length === 0) continue;
    lines.push(`[${TAB_NAME[tab]}]`);
    for (const key of rows) {
      const guide = SCA_FIELD_GUIDE[key];
      const tags = [guide.infer ? "được suy luận" : "chỉ khi đoạn nói", guide.repeat ? "lặp được" : null].filter(Boolean);
      lines.push(`- ${key} [${tags.join(", ")}]: ${guide.meaning}.${catalogHint(key)}`);
    }
  }
  return lines.join("\n");
}
