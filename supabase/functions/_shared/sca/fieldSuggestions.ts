import { SCA_QUICK_SECTORS } from "./core/quickAdd.ts";
import type { ScaFieldKey } from "./types.ts";

/**
 * Ready-made answers for a field: tap to add or remove one, the rest is still free text.
 * The personality criteria follow the agreed "Tâm lý & hành vi" set (8 sections, SCA_PSYCH_ORDER);
 * "Phong cách giao tiếp" is DISC + VAKAD scores instead (core/commProfile), shown like the HR cards.
 * Chips are for tapping in the form; AI analysis writes a paragraph, not only these phrases.
 */
export const SCA_FIELD_SUGGESTIONS: Partial<Record<ScaFieldKey, readonly string[]>> = {
  // Tab 1 — Hồ sơ nhân vật
  sector: SCA_QUICK_SECTORS,
  position: [
    "Chủ doanh nghiệp",
    "Lãnh đạo cấp cao",
    "Quản lý cấp trung",
    "Chuyên gia đầu ngành",
    "Nắm thực quyền",
    "Có ảnh hưởng trong ngành",
    "Mới lên vị trí",
    "Người của cấp trên",
  ],
  capability: [
    "Điều hành doanh nghiệp",
    "Huy động vốn, tài chính",
    "Pháp lý, thủ tục",
    "Quản lý dự án",
    "Bán hàng, phân phối",
    "Kỹ thuật, thi công",
    "Kết nối quan hệ",
    "Marketing, thương hiệu",
  ],
  experience: [
    "Trên 10 năm trong ngành",
    "Từng làm tập đoàn lớn",
    "Từng làm cơ quan nhà nước",
    "Từng khởi nghiệp",
    "Từng làm dự án lớn",
    "Từng làm ở nước ngoài",
  ],
  achievement: [
    "Dự án lớn đã hoàn thành",
    "Gây dựng doanh nghiệp",
    "Thương vụ lớn",
    "Giải thưởng ngành",
    "Thăng tiến nhanh",
    "Được cộng đồng ghi nhận",
  ],

  // Tab 2 — Tâm lý & hành vi. 2 · Tính cách nổi bật
  personality: [
    "Tham vọng, cầu tiến",
    "Điềm đạm, chín chắn",
    "Cởi mở, hòa đồng",
    "Mạnh mẽ, quyết đoán",
    "Khiêm tốn, giản dị",
    "Cẩn trọng, nguyên tắc",
    "Độc lập, tự chủ",
    "Nhiệt tình, hào phóng",
  ],
  // Older criteria (SCA_QUIET_KEYS): lists kept so old dossiers still show their picks
  temperament: [
    "Điềm tĩnh, tự tin",
    "Uy nghiêm, có uy",
    "Năng động, nhiệt huyết",
    "Nhẹ nhàng, tinh tế",
    "Mạnh mẽ, bản lĩnh",
    "Trầm lặng, kín đáo",
    "Vui vẻ, hài hước",
    "Lạnh lùng, khó gần",
  ],
  values: [
    "Uy tín, danh dự",
    "Gia đình, tình thân",
    "Trung thực, chính trực",
    "Tự do, độc lập",
    "Thành tựu, địa vị",
    "Trách nhiệm, cam kết",
    "Công bằng, nguyên tắc",
    "Cống hiến, cộng đồng",
  ],
  // 3 · Cách ra quyết định (thinking / action_style are older criteria, kept for old dossiers)
  thinking: [
    "Chiến lược, dài hạn",
    "Logic, phân tích",
    "Thực tế, hiệu quả",
    "Sáng tạo, đột phá",
    "Tổng thể, hệ thống",
    "Chi tiết, tỉ mỉ",
    "Linh hoạt, thích nghi",
    "Truyền thống, thận trọng",
  ],
  decision_style: [
    "Lợi ích, hiệu quả",
    "Dữ liệu, bằng chứng",
    "Cảm xúc, trực giác",
    "Kinh nghiệm cá nhân",
    "Niềm tin, mối quan hệ",
    "Nguyên tắc, giá trị",
    "Sự an toàn, ít rủi ro",
    "Ý kiến tập thể, cố vấn",
  ],
  action_style: [
    "Nhanh chóng, quyết liệt",
    "Cẩn trọng, có kế hoạch",
    "Kiên trì, theo đuổi đến cùng",
    "Linh hoạt, tùy tình huống",
    "Chủ động, tiên phong",
    "Cần thúc đẩy, nhắc nhở",
    "Thích tự mình thực hiện",
    "Thích phân công, ủy quyền",
  ],
  // Tab 3 — Động cơ & lợi ích (moved from tab 2)
  driver: [
    "Thành tựu, thành công",
    "Tài chính, lợi nhuận",
    "Quyền lực, ảnh hưởng",
    "Sự công nhận, danh tiếng",
    "Học hỏi, phát triển",
    "Tự do, tự chủ",
    "An toàn, ổn định",
    "Cống hiến, tạo giá trị",
  ],
  priority: [
    "Phát triển sự nghiệp",
    "Kinh doanh, đầu tư",
    "Tài chính, tài sản",
    "Gia đình, con cái",
    "Sức khỏe, chất lượng sống",
    "Mở rộng quan hệ",
    "Học tập, nâng cao năng lực",
    "Cân bằng cuộc sống",
  ],
  // 4 · Phản ứng trước lợi ích
  on_opportunity: [
    "Chủ động tìm hiểu",
    "Yêu cầu bằng chứng",
    "Trì hoãn, chờ xem",
    "Lao vào ngay",
    "Hỏi ý người tin cậy",
    "Đòi đảm bảo",
    "Thử nhỏ trước",
    "Mặc cả thêm",
  ],
  // 5 · Phản ứng trước rủi ro
  on_pressure: [
    "Dừng quyết định",
    "Tìm chuyên gia",
    "Yêu cầu bảo đảm",
    "Chia nhỏ rủi ro",
    "Chấp nhận nếu lợi lớn",
    "Rút lui ngay",
    "Đẩy trách nhiệm cho người khác",
    "Bình tĩnh xử lý",
  ],
  // 6 · Phản ứng khi bất đồng
  on_conflict: [
    "Tranh luận thẳng",
    "Lắng nghe",
    "Thương lượng",
    "Rút lui",
    "Im lặng, giữ ý",
    "Nhờ người trung gian",
    "Dùng vị thế để ép",
    "Tìm điểm chung",
  ],
  // 7 · Hành vi trong quan hệ
  relationship_style: [
    "Giữ lời hứa",
    "Hay hỗ trợ người khác",
    "Chủ động kết nối",
    "Giữ khoảng cách",
    "Trọng tình nghĩa, lâu dài",
    "Thực dụng, theo lợi ích",
    "Chọn lọc, ít nhưng sâu",
    "Nhớ ơn, nhớ oán",
  ],
  // 8 · Xu hướng quan hệ (Relationship Timeline)
  psych_shift: [
    "Ban đầu dè dặt",
    "Dần cởi mở hơn",
    "Tin tưởng hơn",
    "Xa cách hơn",
    "Nóng lạnh thất thường",
    "Ổn định, ít thay đổi",
    "Thay đổi sau sự việc lớn",
    "Cởi mở khi có lợi ích chung",
  ],
};

const SEPARATOR = /\s*;\s*/;

/** The picked suggestions are kept as "A; B; C" so a suggestion that itself has a comma stays one item. */
export function splitPicks(value: string): string[] {
  return value
    .split(SEPARATOR)
    .map((item) => item.trim())
    .filter(Boolean);
}

export function hasPick(value: string, option: string): boolean {
  const target = option.toLowerCase();
  return splitPicks(value).some((item) => item.toLowerCase() === target);
}

/** Tap a suggestion: remove it when already there, otherwise add it after what is written. */
export function togglePick(value: string, option: string, max = 500): string {
  const items = splitPicks(value);
  const target = option.toLowerCase();
  const next = items.some((item) => item.toLowerCase() === target)
    ? items.filter((item) => item.toLowerCase() !== target)
    : [...items, option];
  return next.join("; ").slice(0, max);
}
