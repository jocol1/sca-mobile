import type { ChatTool } from "../../vendor/chatToolTypes.ts";
import {
  SCA_CONTACT_SOURCES,
  SCA_FOLLOW_UP_STATUSES,
  SCA_INTERACTION_KINDS,
  SCA_RELATION_TYPES,
  SCA_VISIBILITIES,
} from "../../vendor/scaStages.ts";
import type { ScaAgentToolName } from "../../vendor/agentTypes.ts";
import { SCA_FIELD_KEYS } from "../../types.ts";

/**
 * The tools the SCA assistant agent can call. Read tools run at once on the server;
 * write tools never run here — each call becomes a card the user must confirm.
 * Schemas are plain JSON Schema (type/properties/required/enum/items/description only),
 * which every provider accepts, Gemini included.
 */

const str = (description: string) => ({ type: "string", description });
const strEnum = (values: readonly string[], description: string) => ({ type: "string", enum: [...values], description });
const obj = (properties: Record<string, unknown>, required: string[] = []) => ({ type: "object", properties, required });

const DOSSIER_ID = str("id hồ sơ Smart (lấy từ kết quả search_people / get_profile)");
const SOURCE = strEnum(SCA_CONTACT_SOURCES, "nguồn của liên hệ: internal = nhân sự công ty, pending = chờ, external = liên hệ ngoài");
const SOURCE_REF = str("mã liên hệ trong Nguồn (lấy từ kết quả search_people)");
const contactRef = (what: string) =>
  obj({ source: SOURCE, source_ref: SOURCE_REF, name: str(`tên ${what}, chỉ dùng khi chưa có source/source_ref`) });

const FIELD_PROPS = Object.fromEntries(SCA_FIELD_KEYS.map((key) => [key, { type: "string" }]));
const FIELDS = {
  type: "object",
  description:
    "Các trường hồ sơ Smart cần ghi, chỉ gửi trường cần đổi; chuỗi rỗng = xoá trường. Hay dùng: alias (bí danh), full_name (họ tên), phone, birth_date (ngày sinh, dd/mm/yyyy hoặc năm), company (nơi công tác), title (chức vụ), sector (lĩnh vực), position, experience (kinh nghiệm, nghề trước đây), capability, achievement, personal_note (ghi chú).",
  properties: FIELD_PROPS,
};

export const SCA_READ_TOOLS = [
  "search_people",
  "get_profile",
  "find_smart_duplicates",
  "scan_source_duplicates",
  "find_opportunity",
  "list_follow_ups",
  "list_groups",
  "find_common",
  "show_people",
] as const;
export type ScaReadToolName = (typeof SCA_READ_TOOLS)[number];

const READ_TOOLS: ChatTool[] = [
  {
    name: "search_people",
    description:
      "Tìm người theo tên, bí danh, SĐT, công ty, chức vụ, nghề, nơi chốn. place: smart = hồ sơ Smart (Liên hệ của tôi), source = Nguồn liên hệ (danh bạ thô), both = cả hai. Trả về id để dùng cho các công cụ khác.",
    parameters: obj({ query: str("từ khoá cần tìm, bỏ các từ hỏi"), place: strEnum(["smart", "source", "both"], "nơi tìm") }, ["query"]),
  },
  {
    name: "get_profile",
    description: "Đọc đầy đủ một hồ sơ: hồ sơ Smart theo dossier_id, hoặc liên hệ Nguồn theo source + source_ref. Có danh sách quan hệ kèm id để xoá.",
    parameters: obj({ dossier_id: DOSSIER_ID, source: SOURCE, source_ref: SOURCE_REF }),
  },
  {
    name: "find_smart_duplicates",
    description: "Liệt kê các cặp hồ sơ Smart nghi trùng (cùng tên/bí danh hoặc cùng SĐT), kèm id.",
    parameters: obj({}),
  },
  {
    name: "scan_source_duplicates",
    description: "Quét và liệt kê các cặp nghi trùng trong Nguồn liên hệ.",
    parameters: obj({}),
  },
  {
    name: "find_opportunity",
    description: "Tìm trong hồ sơ Smart những người phù hợp một nhu cầu (hợp tác, cần ai giúp, muốn làm việc gì), kèm lý do.",
    parameters: obj({ need: str("nhu cầu, viết rõ") }, ["need"]),
  },
  {
    name: "list_follow_ups",
    description: "Liệt kê việc nhắc liên hệ (follow-up), kèm id để đánh dấu xong/huỷ.",
    parameters: obj({ status: strEnum(SCA_FOLLOW_UP_STATUSES, "lọc theo trạng thái") }),
  },
  {
    name: "list_groups",
    description: "Liệt kê nhóm liên hệ của người dùng, kèm id.",
    parameters: obj({}),
  },
  {
    name: "find_common",
    description:
      "Quét toàn bộ hồ sơ Smart. Trả về: (1) facts = chữ trùng, (2) similarities = điểm tương đồng kể cả diễn đạt khác (cùng sở thích), (3) opportunities = cặp bổ sung lợi ích (một người muốn mua đất, một người muốn bán đất). Không cần chọn người: bỏ dossier_ids. Có nêu tên thì truyền dossier_ids. Không bịa.",
    parameters: obj({ dossier_ids: { type: "array", items: { type: "string" }, description: "id hồ sơ Smart; bỏ trống = quét tất cả" } }),
  },
  {
    name: "show_people",
    description:
      "Hiện thẻ người bên dưới câu trả lời. CHỈ gọi khi người dùng muốn XEM hoặc LIỆT KÊ danh sách người (ví dụ 'hiện', 'cho xem', 'liệt kê', 'danh sách'). Truyền id lấy từ search_people / find_opportunity.",
    parameters: obj({
      dossier_ids: { type: "array", items: { type: "string" }, description: "id hồ sơ Smart cần hiện" },
      sources: { type: "array", items: obj({ source: SOURCE, source_ref: SOURCE_REF }, ["source", "source_ref"]), description: "liên hệ Nguồn cần hiện" },
    }),
  },
];

/** Write tools offered to the agent (each becomes a confirm card). Legacy-only tools are left out. */
export const SCA_AGENT_WRITE_TOOLS = [
  "update_smart_profile",
  "create_smart_person",
  "set_smart_favorite",
  "merge_smart_profiles",
  "promote_to_smart",
  "demote_from_smart",
  "create_contact",
  "update_contact",
  "delete_contact",
  "set_contact_visibility",
  "add_tags",
  "set_notes",
  "create_contact_note",
  "create_personal_note",
  "add_group_members",
  "create_relation",
  "delete_relation",
  "create_follow_up",
  "complete_follow_up",
  "log_interaction",
  "resolve_duplicate",
  "ignore_duplicate",
] as const satisfies readonly ScaAgentToolName[];
export type ScaAgentWriteToolName = (typeof SCA_AGENT_WRITE_TOOLS)[number];

const CONTACT_PATCH = {
  full_name: str("họ tên"),
  job_title: str("chức vụ"),
  company: str("công ty"),
  phone: str("số điện thoại"),
  email: str("email"),
  notes: str("ghi chú"),
};

const WRITE_TOOLS: Record<ScaAgentWriteToolName, { description: string; parameters: Record<string, unknown> }> = {
  update_smart_profile: {
    description: "Sửa/bổ sung thông tin một hồ sơ Smart đã có. Dùng khi người dùng kể thêm thông tin về một người đã có.",
    parameters: obj({ dossier_id: DOSSIER_ID, fields: FIELDS }, ["dossier_id", "fields"]),
  },
  create_smart_person: {
    description: "Thêm người MỚI vào Smart. Chỉ dùng khi đã tìm và chắc chắn người này chưa có.",
    parameters: obj({ fields: FIELDS }, ["fields"]),
  },
  set_smart_favorite: {
    description: "Đánh dấu hoặc bỏ yêu thích một hồ sơ Smart.",
    parameters: obj({ dossier_id: DOSSIER_ID, favorite: { type: "boolean" } }, ["dossier_id", "favorite"]),
  },
  merge_smart_profiles: {
    description: "Gộp hai hồ sơ Smart trùng: giữ keep_id, bổ sung thông tin của drop_id rồi cất drop_id vào lưu trữ.",
    parameters: obj({ keep_id: str("id hồ sơ giữ lại (nhiều thông tin hơn)"), drop_id: str("id hồ sơ gộp vào") }, ["keep_id", "drop_id"]),
  },
  promote_to_smart: {
    description: "Đưa một liên hệ từ Nguồn vào Smart.",
    parameters: obj({ source: SOURCE, source_ref: SOURCE_REF }, ["source", "source_ref"]),
  },
  demote_from_smart: {
    description: "Đưa một người ra khỏi Smart (hồ sơ vẫn ở Nguồn liên hệ).",
    parameters: obj({ dossier_id: DOSSIER_ID }, ["dossier_id"]),
  },
  create_contact: {
    description: "Tạo liên hệ mới trong Nguồn liên hệ (riêng tư mặc định).",
    parameters: obj({ ...CONTACT_PATCH, visibility: strEnum(SCA_VISIBILITIES, "riêng tư hay công ty") }, ["full_name"]),
  },
  update_contact: {
    description: "Sửa một liên hệ ngoài (external) trong Nguồn. Không sửa được hồ sơ nhân sự (internal).",
    parameters: obj({ source: SOURCE, source_ref: SOURCE_REF, ...CONTACT_PATCH, address: str("địa chỉ") }, ["source", "source_ref"]),
  },
  delete_contact: {
    description: "Xoá một liên hệ ngoài (external) khỏi Nguồn.",
    parameters: obj({ source: SOURCE, source_ref: SOURCE_REF }, ["source", "source_ref"]),
  },
  set_contact_visibility: {
    description: "Đổi liên hệ ngoài thành riêng tư hoặc chia sẻ công ty.",
    parameters: obj({ source: SOURCE, source_ref: SOURCE_REF, visibility: strEnum(SCA_VISIBILITIES, "") }, ["source", "source_ref", "visibility"]),
  },
  add_tags: {
    description: "Gắn nhãn cho một liên hệ trong Nguồn.",
    parameters: obj({ source: SOURCE, source_ref: SOURCE_REF, tags: { type: "array", items: { type: "string" } } }, ["source", "source_ref", "tags"]),
  },
  set_notes: {
    description: "Ghi đè ô ghi chú riêng của một liên hệ trong Nguồn.",
    parameters: obj({ source: SOURCE, source_ref: SOURCE_REF, notes: str("nội dung") }, ["source", "source_ref", "notes"]),
  },
  create_contact_note: {
    description: "Thêm một ghi chú mới (tiêu đề + nội dung) cho một liên hệ trong Nguồn.",
    parameters: obj({ source: SOURCE, source_ref: SOURCE_REF, title: str("tiêu đề"), content: str("nội dung") }, ["source", "source_ref", "content"]),
  },
  create_personal_note: {
    description: "Lưu ghi chú vào sidebar Ghi chú của người dùng (điểm chung, tóm tắt buổi chat…). Không gắn một liên hệ.",
    parameters: obj({ title: str("tiêu đề"), content: str("nội dung") }, ["content"]),
  },
  add_group_members: {
    description: "Thêm liên hệ (trong Nguồn) vào một nhóm thủ công (group_id từ list_groups).",
    parameters: obj(
      { group_id: str("id nhóm"), members: { type: "array", items: obj({ source: SOURCE, source_ref: SOURCE_REF }, ["source", "source_ref"]) } },
      ["group_id", "members"],
    ),
  },
  create_relation: {
    description: "Thêm quan hệ giữa hai liên hệ trong Nguồn.",
    parameters: obj(
      {
        from: contactRef("người thứ nhất"),
        to: contactRef("người thứ hai"),
        relation_type: strEnum(SCA_RELATION_TYPES, "loại quan hệ"),
        event_context: str("bối cảnh, ví dụ 'bạn đại học'"),
      },
      ["from", "to", "relation_type"],
    ),
  },
  delete_relation: {
    description: "Xoá một mối quan hệ đã có (id lấy từ get_profile / danh sách quan hệ).",
    parameters: obj({ id: str("id cạnh quan hệ") }, ["id"]),
  },
  create_follow_up: {
    description: "Đặt nhắc liên hệ lại một người trong Nguồn vào một ngày.",
    parameters: obj({ source: SOURCE, source_ref: SOURCE_REF, due_at: str("ngày YYYY-MM-DD"), note: str("ghi chú") }, ["source", "source_ref", "due_at"]),
  },
  complete_follow_up: {
    description: "Đánh dấu một follow-up là xong hoặc huỷ (id từ list_follow_ups).",
    parameters: obj({ id: str("id follow-up"), status: strEnum(SCA_FOLLOW_UP_STATUSES, "") }, ["id"]),
  },
  log_interaction: {
    description: "Ghi một lần tương tác (gọi, gặp, email, nhắn tin, ghi chú) với một liên hệ trong Nguồn.",
    parameters: obj({ source: SOURCE, source_ref: SOURCE_REF, kind: strEnum(SCA_INTERACTION_KINDS, ""), content: str("nội dung") }, ["source", "source_ref", "kind"]),
  },
  resolve_duplicate: {
    description: "Gộp một cặp trùng trong Nguồn (từ scan_source_duplicates): giữ keep, gộp drop.",
    parameters: obj({ keep: contactRef("người giữ"), drop: contactRef("người gộp") }, ["keep", "drop"]),
  },
  ignore_duplicate: {
    description: "Bỏ qua một cặp nghi trùng trong Nguồn, không gộp.",
    parameters: obj({ keep: contactRef("người thứ nhất"), drop: contactRef("người thứ hai") }, ["keep", "drop"]),
  },
};

export function scaAgentTools(): ChatTool[] {
  const writes = SCA_AGENT_WRITE_TOOLS.map((name) => ({ name, ...WRITE_TOOLS[name] }));
  return [...READ_TOOLS, ...writes];
}

export function isScaReadTool(name: string): name is ScaReadToolName {
  return (SCA_READ_TOOLS as readonly string[]).includes(name);
}

export function isScaAgentWriteTool(name: string): name is ScaAgentWriteToolName {
  return (SCA_AGENT_WRITE_TOOLS as readonly string[]).includes(name);
}
