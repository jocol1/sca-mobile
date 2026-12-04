import { z } from "npm:zod@4.4.3";
import {
  SCA_AGENT_TOOLS,
  type ScaAgentToolName,
} from "./agentTypes.ts";
import { SCA_FIELD_KEYS } from "../types.ts";
import {
  SCA_CONTACT_SOURCES,
  SCA_FOLLOW_UP_STATUSES,
  SCA_INTERACTION_KINDS,
  SCA_RELATION_TYPES,
  SCA_VISIBILITIES,
} from "./scaStages.ts";

const contactHint = z.object({
  name: z.string().optional(),
  source: z.enum(SCA_CONTACT_SOURCES).optional(),
  source_ref: z.string().optional(),
});

export const SCA_TOOL_SCHEMAS: Record<ScaAgentToolName, z.ZodType> = {
  create_relation: z.object({
    from: contactHint,
    to: contactHint,
    relation_type: z.string().min(1).default("knows"),
    event_context: z.string().optional(),
    notes: z.string().optional(),
  }),
  delete_relation: z.object({
    id: z.string().min(1),
  }),
  create_contact: z.object({
    full_name: z.string().min(1),
    job_title: z.string().optional(),
    company: z.string().optional(),
    phone: z.string().optional(),
    email: z.string().optional(),
    notes: z.string().optional(),
    visibility: z.enum(SCA_VISIBILITIES).optional(),
  }),
  update_contact: z.object({
    source: z.enum(SCA_CONTACT_SOURCES),
    source_ref: z.string().min(1),
    full_name: z.string().optional(),
    job_title: z.string().optional(),
    company: z.string().optional(),
    phone: z.string().optional(),
    email: z.string().optional(),
    address: z.string().optional(),
    notes: z.string().optional(),
  }),
  delete_contact: z.object({
    source: z.enum(SCA_CONTACT_SOURCES),
    source_ref: z.string().min(1),
  }),
  set_contact_visibility: z.object({
    source: z.enum(SCA_CONTACT_SOURCES),
    source_ref: z.string().min(1),
    visibility: z.enum(SCA_VISIBILITIES),
  }),
  add_tags: z.object({
    source: z.enum(SCA_CONTACT_SOURCES),
    source_ref: z.string().min(1),
    tags: z.array(z.string().min(1)).min(1),
  }),
  set_notes: z.object({
    source: z.enum(SCA_CONTACT_SOURCES),
    source_ref: z.string().min(1),
    notes: z.string(),
  }),
  create_follow_up: z.object({
    source: z.enum(SCA_CONTACT_SOURCES),
    source_ref: z.string().min(1),
    due_at: z.string().min(4),
    note: z.string().optional(),
  }),
  complete_follow_up: z.object({
    id: z.string().min(1),
    status: z.enum(SCA_FOLLOW_UP_STATUSES).optional(),
  }),
  log_interaction: z.object({
    source: z.enum(SCA_CONTACT_SOURCES),
    source_ref: z.string().min(1),
    kind: z.enum(SCA_INTERACTION_KINDS),
    content: z.string().optional(),
  }),
  merge_duplicates: z.object({
    targetId: z.string().min(1),
    sourceId: z.string().min(1),
  }),
  promote_to_smart: z.object({
    contact: contactHint.optional(),
    source: z.enum(SCA_CONTACT_SOURCES).optional(),
    source_ref: z.string().optional(),
  }),
  demote_from_smart: z.object({
    dossier_id: z.string().optional(),
    contact: contactHint.optional(),
    source: z.enum(SCA_CONTACT_SOURCES).optional(),
    source_ref: z.string().optional(),
  }),
  update_smart_profile: z.object({
    dossier_id: z.string().optional(),
    contact: contactHint.optional(),
    source: z.enum(SCA_CONTACT_SOURCES).optional(),
    source_ref: z.string().optional(),
    fields: z.partialRecord(z.enum(SCA_FIELD_KEYS), z.string()),
  }),
  set_smart_favorite: z.object({
    dossier_id: z.string().optional(),
    contact: contactHint.optional(),
    source: z.enum(SCA_CONTACT_SOURCES).optional(),
    source_ref: z.string().optional(),
    favorite: z.boolean().default(true),
  }),
  merge_smart_profiles: z.object({
    keep_id: z.string().min(1),
    drop_id: z.string().min(1),
  }),
  create_smart_person: z.object({
    fields: z.partialRecord(z.enum(SCA_FIELD_KEYS), z.string()),
  }),
  add_group_members: z.object({
    group_id: z.string().min(1),
    members: z.array(z.object({ source: z.enum(SCA_CONTACT_SOURCES), source_ref: z.string().min(1) })).min(1),
  }),
  create_contact_note: z.object({
    source: z.enum(SCA_CONTACT_SOURCES),
    source_ref: z.string().min(1),
    title: z.string().optional(),
    content: z.string().min(1),
  }),
  create_personal_note: z.object({
    title: z.string().optional(),
    content: z.string().min(1),
  }),
  scan_duplicates: z.object({}),
  resolve_duplicate: z.object({
    keep: contactHint,
    drop: contactHint,
  }),
  ignore_duplicate: z.object({
    keep: contactHint,
    drop: contactHint,
  }),
};

export const SCA_TOOL_HINTS: Record<ScaAgentToolName, string> = {
  create_relation: "Thêm mối quan hệ giữa hai người trong danh bạ của user.",
  delete_relation: "Xoá một cạnh quan hệ theo id.",
  create_contact: "Tạo liên hệ cá nhân (private) cho user đang hỏi.",
  update_contact: "Sửa liên hệ cá nhân. Không sửa hồ sơ HR nội bộ.",
  delete_contact: "Xoá liên hệ cá nhân. Không xoá hồ sơ HR.",
  set_contact_visibility: "Đổi riêng tư/công ty cho liên hệ cá nhân.",
  add_tags: "Gắn nhãn overlay cá nhân.",
  set_notes: "Ghi chú overlay cá nhân.",
  create_follow_up: "Đặt nhắc liên hệ lại (follow-up) cho user.",
  complete_follow_up: "Đánh dấu follow-up xong/huỷ.",
  log_interaction: "Ghi một tương tác (gọi, gặp, email…).",
  merge_duplicates: "Gộp hai liên hệ cá nhân trùng (theo id).",
  promote_to_smart: "Chuyển một người từ danh bạ vào Smart Contact.",
  demote_from_smart: "Xóa một người khỏi Smart (hồ sơ vẫn ở Contact Sources).",
  update_smart_profile: "Sửa thông tin hồ sơ của một người đã có trong Smart (SĐT, công ty, chức vụ, lĩnh vực, ghi chú…).",
  set_smart_favorite: "Đánh dấu hoặc bỏ đánh dấu yêu thích cho một người trong Smart.",
  merge_smart_profiles: "Gộp hai hồ sơ Smart trùng nhau: giữ một người, thông tin của người kia được bổ sung vào rồi người đó được cất đi (lưu trữ).",
  create_smart_person: "Thêm một người mới thẳng vào Smart (cần ít nhất bí danh hoặc họ tên).",
  add_group_members: "Thêm một hoặc nhiều liên hệ vào một nhóm thủ công.",
  create_contact_note: "Thêm một ghi chú (tiêu đề + nội dung) cho một liên hệ.",
  create_personal_note: "Lưu một ghi chú vào sidebar Ghi chú của người dùng (không gắn một liên hệ).",
  scan_duplicates: "Quét các cặp nghi trùng trong Nguồn liên hệ (không áp dụng cho hồ sơ Smart).",
  resolve_duplicate: "Gộp trùng: giữ một người, gộp/xóa người kia. User phải xác nhận.",
  ignore_duplicate: "Bỏ qua một cặp nghi trùng, không gộp.",
};

export function isScaAgentTool(raw: string): raw is ScaAgentToolName {
  return (SCA_AGENT_TOOLS as readonly string[]).includes(raw);
}

export function isKnownRelationType(raw: string): boolean {
  return (SCA_RELATION_TYPES as readonly string[]).includes(raw);
}

export function toolCatalogPrompt(): string {
  const lines = SCA_AGENT_TOOLS.map((name) => `- ${name}: ${SCA_TOOL_HINTS[name]}`);
  return `Khi user muốn THAY ĐỔI dữ liệu (thêm quan hệ, tạo/sửa/xoá liên hệ, thêm/xóa Smart, quét/gộp trùng, ghi chú, follow-up…), trả lời tiếng Việt ngắn rồi append đúng một khối:
\`\`\`proposal
{"tool":"${SCA_AGENT_TOOLS.join("|")}","preview":"câu mô tả tiếng Việt để user xác nhận","args":{}}
\`\`\`
Tools:
${lines.join("\n")}
Với create_relation, args: {"from":{"name":"..."},"to":{"name":"..."},"relation_type":"classmate|friend|knows|...","event_context":"bạn đại học"}.
Với promote_to_smart / demote_from_smart, args: {"contact":{"name":"..."}}.
Với update_smart_profile, args: {"dossier_id":"<id hồ sơ đang mở nếu có>" hoặc "contact":{"name":"..."},"fields":{"phone":"0901234567","company":"ABC","title":"Giám đốc","sector":"Bất động sản","personal_note":"..."}} (chỉ gửi các trường cần đổi; giá trị rỗng = xoá trường).
Với set_smart_favorite, args: {"dossier_id":"<id hồ sơ đang mở nếu có>" hoặc "contact":{"name":"..."},"favorite":true}.
Với merge_smart_profiles, args: {"keep_id":"<id người giữ>","drop_id":"<id người gộp vào>"} — chỉ dùng id trong danh sách "cặp hồ sơ Smart nghi trùng", giữ người có nhiều thông tin hơn; mỗi lần đề xuất MỘT cặp.
Với resolve_duplicate / ignore_duplicate, args: {"keep":{"name":"..."},"drop":{"name":"..."}} (keep = người giữ, drop = người gộp/bỏ).
Với scan_duplicates, args: {}.
Trong preview và câu trả lời KHÔNG ghi id/UUID (chỉ để trong args); hai người trùng tên thì phân biệt bằng SĐT hoặc công ty, ví dụ "Gộp Thầy Cần (0859909294) với Thầy Cần (chưa có SĐT)".
Chỉ đề xuất, không nói là đã lưu. User phải bấm Xác nhận. Không bịa source_ref. Hồ sơ nội bộ (HR) không được sửa/xoá.`;
}
