import type { CommProfile, DiscCode, VakadCode } from "./commProfile.ts";

export type CommGuideEntry = { name: string; what: string; approach: string; avoid: string };

/**
 * What each DISC letter means and how to talk to someone strong in it.
 * Same wording as the HR DISC guide (features/hr/assessment/utils/discMeta.ts) — keep them in step.
 */
export const DISC_GUIDE: Record<DiscCode, CommGuideEntry> = {
  D: {
    name: "Dominance (Thống trị/Quyết đoán)",
    what: "Thẳng thắn, nhanh, thích kiểm soát và muốn thấy kết quả.",
    approach:
      "Đi thẳng vào vấn đề, tập trung vào mục tiêu và kết quả (ROI), ngắn gọn, súc tích. Hãy để họ là người đưa ra quyết định cuối cùng.",
    avoid: "Nói vòng vo, dài dòng, lặp đi lặp lại hoặc cố gắng kiểm soát họ.",
  },
  I: {
    name: "Influence (Ảnh hưởng/Tương tác)",
    what: "Cởi mở, nhiệt tình, thích được chú ý, thích kết nối và ý tưởng mới.",
    approach:
      "Cởi mở, thân thiện, dành thời gian hỏi thăm cá nhân, khen ngợi và lắng nghe những ý tưởng của họ. Sử dụng ngôn ngữ cơ thể hào hứng.",
    avoid: "Quá khô khan, chỉ nói về số liệu, hoặc phớt lờ sự hiện diện của họ.",
  },
  C: {
    name: "Compliance (Tuân thủ/Cẩn trọng)",
    what: "Chi tiết, chính xác, trọng quy trình, cần bằng chứng trước khi tin.",
    approach:
      "Chuẩn bị kỹ số liệu, dẫn chứng thực tế, logic chặt chẽ. Tôn trọng không gian riêng và sự chuyên nghiệp của họ.",
    avoid: "Nói suông, thiếu bằng chứng, hứa hẹn viển vông hoặc quá suồng sã.",
  },
  S: {
    name: "Steadiness (Kiên định/Điềm tĩnh)",
    what: "Điềm đạm, biết lắng nghe, trung thành, cần sự ổn định và an toàn.",
    approach:
      "Nói chuyện nhẹ nhàng, kiên nhẫn, đưa ra lộ trình cụ thể để họ cảm thấy an tâm. Hãy thể hiện sự quan tâm chân thành đến họ.",
    avoid: "Ép họ ra quyết định quá nhanh, thay đổi kế hoạch đột ngột hoặc tranh luận gay gắt.",
  },
};

/** VAKAD: the sense a person takes information in by, and how to reach them through it. */
export const VAKAD_GUIDE: Record<VakadCode, CommGuideEntry> = {
  V: {
    name: "Visual (Thị giác)",
    what: "Hiểu nhanh qua hình ảnh, sơ đồ, tài liệu trình bày rõ; hay nói \"nhìn\", \"thấy\", \"hình dung\".",
    approach: "Cho xem hình, bản vẽ, sa bàn, slide gọn đẹp; dẫn đi xem tận nơi.",
    avoid: "Chỉ nói miệng dài dòng, tài liệu rối mắt.",
  },
  A: {
    name: "Auditory (Thính giác)",
    what: "Thích nghe và nói chuyện, nhớ lời nói và giọng điệu; hay nói \"nghe\", \"kể\", \"nghe có vẻ\".",
    approach: "Gọi điện, gặp trò chuyện, kể câu chuyện; chú ý giọng nói và nhịp nói.",
    avoid: "Chỉ gửi văn bản dài, nói chuyện ở chỗ ồn ào.",
  },
  K: {
    name: "Kinesthetic (Xúc giác)",
    what: "Cần trải nghiệm, cảm nhận, cầm nắm; quyết theo cảm giác; hay nói \"cảm thấy\", \"thoải mái\".",
    approach: "Mời đi xem thực tế, trải nghiệm, gặp mặt thân tình; cho họ thời gian cảm nhận.",
    avoid: "Ép quyết nhanh, chỉ đưa số liệu khô khan.",
  },
  AD: {
    name: "Auditory digital (Nội tâm)",
    what: "Nghĩ theo logic, quy trình, số liệu; tự hỏi \"có hợp lý không\"; hay nói \"hợp lý\", \"suy nghĩ\", \"quy trình\".",
    approach: "Gửi tài liệu, số liệu, lập luận có thứ tự; cho thời gian suy nghĩ trước khi chốt.",
    avoid: "Nói cảm tính, thiếu căn cứ, thúc quyết ngay.",
  },
};

export type TopCommGuide = { model: "disc" | "vakad"; code: string; entry: CommGuideEntry };

function topCode<T extends string>(scores: Partial<Record<T, number>>): T | null {
  const entries = (Object.entries(scores) as [T, number][]).filter(([, score]) => score > 0);
  if (entries.length === 0) return null;
  return entries.reduce((best, entry) => (entry[1] > best[1] ? entry : best))[0];
}

/** The strongest DISC letter and strongest VAKAD letter, for "how to talk to this person". */
export function topCommGuides(profile: CommProfile): TopCommGuide[] {
  const out: TopCommGuide[] = [];
  const disc = topCode(profile.disc);
  const vakad = topCode(profile.vakad);
  if (disc) out.push({ model: "disc", code: disc, entry: DISC_GUIDE[disc] });
  if (vakad) out.push({ model: "vakad", code: vakad, entry: VAKAD_GUIDE[vakad] });
  return out;
}
