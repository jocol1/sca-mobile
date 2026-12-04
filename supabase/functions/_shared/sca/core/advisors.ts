/**
 * The 12 advisors of the "AI Quân Sư" tab: each looks at a person through one lens and asks 5 core
 * questions in a fixed order. Text is the agreed Vietnamese set (Bộ 12 nhân vật — 60 câu hỏi cốt lõi).
 */
export const SCA_ADVISOR_IDS = [
  "gia_hu",
  "quach_gia",
  "truong_luong",
  "gia_cat_luong",
  "tuan_uc",
  "tu_ma_y",
  "tao_thao",
  "luu_bi",
  "ton_quyen",
  "ly_the_dan",
  "chu_nguyen_chuong",
  "han_tin",
] as const;

export type ScaAdvisorId = (typeof SCA_ADVISOR_IDS)[number];

export type ScaAdvisor = {
  id: ScaAdvisorId;
  name: string;
  /** Short lens shown as a chip ("Nỗi sợ & Phòng bị"). */
  lens: string;
  /** One line under the name ("Nhìn thấu nỗi sợ"). */
  headline: string;
  /** The order the 5 questions walk through ("Sợ gì → Giữ gì → …"). */
  flow: string;
  questions: readonly [string, string, string, string, string];
  /** I: advisors who read people and timing · II: leaders who read people and build power. */
  group: "I" | "II";
  /** Initials badge colour if the portrait under /images/sca/advisors/<id>.jpg is missing. */
  tone: string;
};

export const SCA_ADVISORS: readonly ScaAdvisor[] = [
  {
    id: "gia_hu",
    name: "Giả Hủ",
    lens: "Nỗi sợ & Phòng bị",
    headline: "Nhìn thấu nỗi sợ",
    flow: "Sợ gì → Giữ gì → Tránh gì → Tin gì → Làm gì",
    questions: [
      "Người này sợ mất điều gì nhất?",
      "Họ đang cố bảo vệ điều gì bằng mọi giá?",
      "Điều gì khiến họ chần chừ hoặc không dám quyết định?",
      "Điều kiện nào khiến họ thực sự yên tâm?",
      "Nên đề xuất điều gì để họ an tâm hợp tác?",
    ],
    group: "I",
    tone: "#7C5CE0",
  },
  {
    id: "quach_gia",
    name: "Quách Gia",
    lens: "Thời cơ & Đột phá",
    headline: "Nắm bắt thời cơ",
    flow: "Muốn gì → Thiếu gì → Biến gì → Cơ gì → Làm ngay gì",
    questions: [
      "Người này đang khao khát điều gì nhất lúc này?",
      "Điều gì đang cản họ đạt được mong muốn ấy?",
      "Điều gì vừa thay đổi khiến họ có thể hành động?",
      "Cơ hội nào đang mở ra mà họ chưa tận dụng?",
      "Nên đề xuất bước nào ngay lúc này để cùng nắm bắt thời cơ?",
    ],
    group: "I",
    tone: "#B45309",
  },
  {
    id: "truong_luong",
    name: "Trương Lương",
    lens: "Nhân tâm & Niềm tin",
    headline: "Thu phục nhân tâm",
    flow: "Chí hướng → Nhân tâm → Niềm tin → Điểm chung → Đồng hành",
    questions: [
      "Người này thực sự muốn trở thành người như thế nào?",
      "Điều gì khiến họ cảm thấy được thấu hiểu và trân trọng?",
      "Họ tin ai, và điều gì tạo nên niềm tin ấy?",
      "Chí hướng và lợi ích chung giữa hai bên là gì?",
      "Làm sao để họ tự nguyện đồng hành lâu dài?",
    ],
    group: "I",
    tone: "#0F766E",
  },
  {
    id: "gia_cat_luong",
    name: "Gia Cát Lượng",
    lens: "Đại cục & Chiến lược",
    headline: "Nhìn toàn bộ thế trận",
    flow: "Thế → Mục tiêu → Người → Nguồn lực → Kế hoạch",
    questions: [
      "Người này đang đứng ở đâu trong thế cuộc?",
      "Đích đến dài hạn mà họ đang theo đuổi là gì?",
      "Ai đang ủng hộ, ảnh hưởng hoặc cản trở mục tiêu ấy?",
      "Họ có gì, thiếu gì và cần liên kết với ai?",
      "Nên xây dựng lộ trình hợp tác như thế nào để cùng thắng?",
    ],
    group: "I",
    tone: "#1D4ED8",
  },
  {
    id: "tuan_uc",
    name: "Tuân Úc",
    lens: "Tổ chức & Nhân tài",
    headline: "Hiểu tổ chức, dùng đúng người",
    flow: "Vai trò → Quyền thực → Người then chốt → Thiếu hụt → Phối hợp",
    questions: [
      "Người này thực sự có quyền quyết định điều gì?",
      "Ai mới là người có tiếng nói quyết định sau cùng?",
      "Ai là cộng sự hoặc người tham mưu họ tin dùng nhất?",
      "Tổ chức của họ đang thiếu nhân tài hoặc nguồn lực nào?",
      "Nên kết nối và phối hợp với ai để việc hợp tác thành công?",
    ],
    group: "I",
    tone: "#047857",
  },
  {
    id: "tu_ma_y",
    name: "Tư Mã Ý",
    lens: "Thế lực & Thời điểm",
    headline: "Giữ thế, đợi thời",
    flow: "Thế mạnh → Điểm yếu → Ràng buộc → Tín hiệu → Thời điểm",
    questions: [
      "Người này đang mạnh ở đâu, yếu ở đâu?",
      "Điều gì khiến họ chưa thể hành động như mong muốn?",
      "Họ đang phải kiêng dè ai hoặc điều gì?",
      "Dấu hiệu nào cho thấy cục diện sắp thay đổi?",
      "Nên tiến tới, thăm dò hay kiên nhẫn chờ thời?",
    ],
    group: "I",
    tone: "#475569",
  },
  {
    id: "tao_thao",
    name: "Tào Tháo",
    lens: "Tài năng & Giá trị thực",
    headline: "Nhìn tài năng và giá trị thực",
    flow: "Tài gì → Có gì → Muốn gì → Dùng vào đâu → Kết quả gì",
    questions: [
      "Người này thực sự có tài năng gì nổi bật?",
      "Họ đang nắm giữ nguồn lực hoặc lợi thế gì?",
      "Điều gì khiến họ sẵn sàng dốc sức?",
      "Nên giao vai trò hoặc tạo cơ hội gì để họ phát huy?",
      "Hai bên có thể cùng tạo ra kết quả lớn đến đâu?",
    ],
    group: "II",
    tone: "#B91C1C",
  },
  {
    id: "luu_bi",
    name: "Lưu Bị",
    lens: "Tình nghĩa & Gắn kết",
    headline: "Lấy nghĩa để kết giao",
    flow: "Trọng gì → Thương ai → Tin ai → Chung chí → Giữ nghĩa",
    questions: [
      "Người này coi trọng điều gì hơn lợi ích trước mắt?",
      "Họ đang hết lòng vì ai hoặc điều gì?",
      "Điều gì khiến họ tin và quý trọng một người?",
      "Hai bên có chung lý tưởng hoặc giá trị nào?",
      "Làm sao giữ được tình nghĩa ngay cả khi lợi ích thay đổi?",
    ],
    group: "II",
    tone: "#C2410C",
  },
  {
    id: "ton_quyen",
    name: "Tôn Quyền",
    lens: "Cân bằng & Liên minh",
    headline: "Cân bằng và liên minh",
    flow: "Thế lực → Phụ thuộc → Tự chủ → Lợi ích chung → Liên minh",
    questions: [
      "Người này đang phải cân bằng những thế lực nào?",
      "Họ đang phụ thuộc vào ai, về điều gì?",
      "Quyền tự chủ nào họ nhất quyết muốn giữ?",
      "Lợi ích chung nào đủ lớn để hình thành liên minh?",
      "Hợp tác thế nào để cả hai cùng mạnh mà không mất thế?",
    ],
    group: "II",
    tone: "#0369A1",
  },
  {
    id: "ly_the_dan",
    name: "Lý Thế Dân",
    lens: "Đại nghiệp & Dùng người",
    headline: "Dùng người để làm đại nghiệp",
    flow: "Đại nghiệp → Tài năng → Can gián → Bổ trợ → Thành tựu",
    questions: [
      "Người này đang muốn làm nên sự nghiệp lớn gì?",
      "Họ có năng lực gì và đang thiếu người giỏi ở đâu?",
      "Họ có sẵn sàng lắng nghe người nói điều trái ý không?",
      "Hai bên có thể bổ trợ nhau để giải quyết việc lớn nào?",
      "Làm sao tập hợp đúng người để biến mục tiêu thành thành tựu?",
    ],
    group: "II",
    tone: "#A16207",
  },
  {
    id: "chu_nguyen_chuong",
    name: "Chu Nguyên Chương",
    lens: "Gốc rễ & Kiểm soát",
    headline: "Hiểu gốc rễ và quyền kiểm soát",
    flow: "Xuất thân → Nỗi lo → Quyền kiểm soát → Lòng tin → Kỷ cương",
    questions: [
      "Trải nghiệm nào đã định hình con người này sâu sắc nhất?",
      "Họ sợ điều gì có thể khiến thành quả của mình sụp đổ?",
      "Quyền kiểm soát nào họ không muốn trao cho người khác?",
      "Điều gì khiến họ tin một người thực sự đáng tin cậy?",
      "Cần thiết lập nguyên tắc và cam kết gì để hợp tác bền vững?",
    ],
    group: "II",
    tone: "#854D0E",
  },
  {
    id: "han_tin",
    name: "Hàn Tín",
    lens: "Tài năng & Trọng dụng",
    headline: "Nhìn tài chưa gặp thời",
    flow: "Tài ẩn → Bất mãn → Khát vọng → Cơ hội → Trọng dụng",
    questions: [
      "Tài năng nào của người này đang bị bỏ phí?",
      "Điều gì khiến họ cảm thấy chưa được đánh giá đúng?",
      "Họ đang khao khát chứng minh điều gì?",
      "Cơ hội nào có thể giúp họ thể hiện năng lực?",
      "Làm sao hợp tác để họ được trọng dụng xứng đáng và cùng tạo thành tựu?",
    ],
    group: "II",
    tone: "#4D7C0F",
  },
];

const BY_ID = new Map<string, ScaAdvisor>(SCA_ADVISORS.map((advisor) => [advisor.id, advisor]));

export function advisorById(id: string): ScaAdvisor | undefined {
  return BY_ID.get(id);
}

export function isAdvisorId(value: unknown): value is ScaAdvisorId {
  return typeof value === "string" && BY_ID.has(value);
}

/** Search by name or lens, accent-insensitive ("gia hu" finds Giả Hủ). */
export function searchAdvisors(query: string): readonly ScaAdvisor[] {
  const fold = (value: string) =>
    value
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .replace(/đ/gi, "d")
      .toLowerCase();
  const needle = fold(query.trim());
  if (!needle) return SCA_ADVISORS;
  return SCA_ADVISORS.filter((advisor) => fold(`${advisor.name} ${advisor.lens} ${advisor.headline}`).includes(needle));
}
