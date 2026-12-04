import type { ScaFieldKey } from "../../_shared/sca/types.ts";
import { SCA_FIELD_SUGGESTIONS } from "../../_shared/sca/fieldSuggestions.ts";
import type { ScaTr } from "../../_shared/sca/i18n/core.ts";

/**
 * English for the tap-to-pick answers. Vietnamese is the source (`fieldSuggestions.ts`); the picked text goes into
 * the field in the language shown, so a dossier written in English stays English.
 */
const EN: Record<string, string> = {
  // Sectors
  "Bất động sản": "Real estate",
  "Đầu tư": "Investment",
  "Tài chính": "Finance",
  "Ngân hàng": "Banking",
  "Xây dựng": "Construction",
  "Pháp lý": "Legal",
  "Công nghệ": "Technology",
  "Thương mại": "Trading",
  "Dịch vụ": "Services",
  "Khác": "Other",
  // Position
  "Chủ doanh nghiệp": "Business owner",
  "Lãnh đạo cấp cao": "Senior executive",
  "Quản lý cấp trung": "Middle manager",
  "Chuyên gia đầu ngành": "Leading expert",
  "Nắm thực quyền": "Holds real power",
  "Có ảnh hưởng trong ngành": "Influential in the industry",
  "Mới lên vị trí": "Newly appointed",
  "Người của cấp trên": "Backed by superiors",
  // Capability
  "Điều hành doanh nghiệp": "Running a business",
  "Huy động vốn, tài chính": "Raising capital, finance",
  "Pháp lý, thủ tục": "Legal, procedures",
  "Quản lý dự án": "Project management",
  "Bán hàng, phân phối": "Sales, distribution",
  "Kỹ thuật, thi công": "Engineering, construction",
  "Kết nối quan hệ": "Networking",
  "Marketing, thương hiệu": "Marketing, branding",
  // Experience
  "Trên 10 năm trong ngành": "10+ years in the industry",
  "Từng làm tập đoàn lớn": "Worked at a large group",
  "Từng làm cơ quan nhà nước": "Worked in government",
  "Từng khởi nghiệp": "Founded a startup",
  "Từng làm dự án lớn": "Worked on major projects",
  "Từng làm ở nước ngoài": "Worked abroad",
  // Achievement
  "Dự án lớn đã hoàn thành": "Completed a major project",
  "Gây dựng doanh nghiệp": "Built a business",
  "Thương vụ lớn": "Closed a big deal",
  "Giải thưởng ngành": "Industry award",
  "Thăng tiến nhanh": "Fast promotion",
  "Được cộng đồng ghi nhận": "Recognised by the community",
  // Personality
  "Tham vọng, cầu tiến": "Ambitious, driven",
  "Điềm đạm, chín chắn": "Calm, mature",
  "Cởi mở, hòa đồng": "Open, sociable",
  "Mạnh mẽ, quyết đoán": "Strong, decisive",
  "Khiêm tốn, giản dị": "Humble, simple",
  "Cẩn trọng, nguyên tắc": "Careful, principled",
  "Độc lập, tự chủ": "Independent, self-reliant",
  "Nhiệt tình, hào phóng": "Enthusiastic, generous",
  // Temperament
  "Điềm tĩnh, tự tin": "Composed, confident",
  "Uy nghiêm, có uy": "Commanding, authoritative",
  "Năng động, nhiệt huyết": "Dynamic, passionate",
  "Nhẹ nhàng, tinh tế": "Gentle, refined",
  "Mạnh mẽ, bản lĩnh": "Strong, bold",
  "Trầm lặng, kín đáo": "Quiet, reserved",
  "Vui vẻ, hài hước": "Cheerful, humorous",
  "Lạnh lùng, khó gần": "Cold, hard to approach",
  // Values
  "Uy tín, danh dự": "Reputation, honour",
  "Gia đình, tình thân": "Family, kinship",
  "Trung thực, chính trực": "Honesty, integrity",
  "Tự do, độc lập": "Freedom, independence",
  "Thành tựu, địa vị": "Achievement, status",
  "Trách nhiệm, cam kết": "Responsibility, commitment",
  "Công bằng, nguyên tắc": "Fairness, principles",
  "Cống hiến, cộng đồng": "Contribution, community",
  // Thinking
  "Chiến lược, dài hạn": "Strategic, long-term",
  "Logic, phân tích": "Logical, analytical",
  "Thực tế, hiệu quả": "Practical, effective",
  "Sáng tạo, đột phá": "Creative, breakthrough",
  "Tổng thể, hệ thống": "Holistic, systematic",
  "Chi tiết, tỉ mỉ": "Detailed, meticulous",
  "Linh hoạt, thích nghi": "Flexible, adaptive",
  "Truyền thống, thận trọng": "Traditional, cautious",
  // Decision style
  "Lợi ích, hiệu quả": "Benefit, effectiveness",
  "Dữ liệu, bằng chứng": "Data, evidence",
  "Cảm xúc, trực giác": "Feelings, intuition",
  "Kinh nghiệm cá nhân": "Personal experience",
  "Niềm tin, mối quan hệ": "Trust, relationships",
  "Nguyên tắc, giá trị": "Principles, values",
  "Sự an toàn, ít rủi ro": "Safety, low risk",
  "Ý kiến tập thể, cố vấn": "Group opinion, advisers",
  // Action style
  "Nhanh chóng, quyết liệt": "Fast, forceful",
  "Cẩn trọng, có kế hoạch": "Careful, planned",
  "Kiên trì, theo đuổi đến cùng": "Persistent, sees it through",
  "Linh hoạt, tùy tình huống": "Flexible, situational",
  "Chủ động, tiên phong": "Proactive, pioneering",
  "Cần thúc đẩy, nhắc nhở": "Needs pushing, reminders",
  "Thích tự mình thực hiện": "Prefers doing it themselves",
  "Thích phân công, ủy quyền": "Prefers delegating",
  // Driver
  "Thành tựu, thành công": "Achievement, success",
  "Tài chính, lợi nhuận": "Money, profit",
  "Quyền lực, ảnh hưởng": "Power, influence",
  "Sự công nhận, danh tiếng": "Recognition, fame",
  "Học hỏi, phát triển": "Learning, growth",
  "Tự do, tự chủ": "Freedom, autonomy",
  "An toàn, ổn định": "Security, stability",
  "Cống hiến, tạo giá trị": "Contributing, creating value",
  // Priority
  "Phát triển sự nghiệp": "Career growth",
  "Kinh doanh, đầu tư": "Business, investment",
  "Tài chính, tài sản": "Finances, assets",
  "Gia đình, con cái": "Family, children",
  "Sức khỏe, chất lượng sống": "Health, quality of life",
  "Mở rộng quan hệ": "Expanding their network",
  "Học tập, nâng cao năng lực": "Learning, building skills",
  "Cân bằng cuộc sống": "Work-life balance",
  // Facing a gain
  "Chủ động tìm hiểu": "Looks into it actively",
  "Yêu cầu bằng chứng": "Asks for evidence",
  "Trì hoãn, chờ xem": "Delays, waits and sees",
  "Lao vào ngay": "Jumps in right away",
  "Hỏi ý người tin cậy": "Asks someone they trust",
  "Đòi đảm bảo": "Wants guarantees",
  "Thử nhỏ trước": "Tries small first",
  "Mặc cả thêm": "Bargains for more",
  // Facing a risk
  "Dừng quyết định": "Puts the decision on hold",
  "Tìm chuyên gia": "Calls in experts",
  "Yêu cầu bảo đảm": "Asks for security",
  "Chia nhỏ rủi ro": "Spreads the risk",
  "Chấp nhận nếu lợi lớn": "Accepts if the upside is big",
  "Rút lui ngay": "Pulls out at once",
  "Đẩy trách nhiệm cho người khác": "Shifts responsibility to others",
  "Bình tĩnh xử lý": "Handles it calmly",
  // In disagreement
  "Tranh luận thẳng": "Argues openly",
  "Lắng nghe": "Listens",
  "Thương lượng": "Negotiates",
  "Rút lui": "Backs off",
  "Im lặng, giữ ý": "Stays quiet, keeps their view",
  "Nhờ người trung gian": "Uses a go-between",
  "Dùng vị thế để ép": "Uses position to press",
  "Tìm điểm chung": "Looks for common ground",
  // Behaviour in relationships
  "Giữ lời hứa": "Keeps promises",
  "Hay hỗ trợ người khác": "Often helps others",
  "Chủ động kết nối": "Reaches out first",
  "Giữ khoảng cách": "Keeps their distance",
  "Trọng tình nghĩa, lâu dài": "Loyal, long-term",
  "Thực dụng, theo lợi ích": "Pragmatic, interest-driven",
  "Chọn lọc, ít nhưng sâu": "Selective, few but deep",
  "Nhớ ơn, nhớ oán": "Remembers favours and slights",
  // Change over time
  "Ban đầu dè dặt": "Reserved at first",
  "Dần cởi mở hơn": "Gradually opening up",
  "Tin tưởng hơn": "Trusting more",
  "Xa cách hơn": "Growing distant",
  "Nóng lạnh thất thường": "Blows hot and cold",
  "Ổn định, ít thay đổi": "Steady, little change",
  "Thay đổi sau sự việc lớn": "Changed after a major event",
  "Cởi mở khi có lợi ích chung": "Opens up when interests align",
};

const id = (text: string) => `data.chip.${text}`;

/** One suggestion in the SCA language. */
export function suggestionText(text: string, tr: ScaTr): string {
  return tr(id(text), text, EN[text] ?? text);
}

/** The ready answers of a field in the SCA language. */
export function fieldSuggestionsIn(key: ScaFieldKey, tr: ScaTr): readonly string[] | undefined {
  return SCA_FIELD_SUGGESTIONS[key]?.map((option) => suggestionText(option, tr));
}

/** vi/en sources for the translation store. */
export function suggestionCatalogEntries(): { id: string; vi: string; en: string }[] {
  return Object.entries(EN).map(([vi, en]) => ({ id: id(vi), vi, en }));
}
