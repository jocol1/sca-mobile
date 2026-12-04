import { sca as scaCopy } from "../../i18n/scaModule.ts";
import type { ScaAgentProposal } from "../../vendor/agentTypes.ts";
import type { ScaDossier } from "../../types.ts";
import { dossierMeta } from "../person.ts";

/**
 * The sentence on a confirm card, written by the server from real data (names, field labels),
 * never by the model — so it cannot leak ids or describe something other than what will run.
 */

const VALUE_MAX = 80;
const clip = (value: string) => (value.length > VALUE_MAX ? `${value.slice(0, VALUE_MAX - 1)}…` : value);

function fieldLabel(key: string): string {
  const entry = (scaCopy as Record<string, { default?: string } | undefined>)[`field_${key}`];
  return entry?.default ?? key;
}

/** Name plus a phone or company, so two people with one name read apart. */
export function dossierLabel(dossier: ScaDossier | undefined): string {
  if (!dossier) return "hồ sơ không rõ";
  const meta = dossierMeta(dossier);
  const hint = meta.phone || meta.company;
  return hint ? `${dossier.displayName} (${hint})` : dossier.displayName;
}

const VISIBILITY: Record<string, string> = { private: "riêng tư", company: "chia sẻ công ty" };
const INTERACTION: Record<string, string> = { call: "cuộc gọi", meet: "buổi gặp", email: "email", message: "tin nhắn", note: "ghi chú", created: "tạo mới" };

function slotName(proposal: ScaAgentProposal, slot: string, fallback = "người này"): string {
  const resolved = proposal.resolved?.[slot];
  if (resolved?.status === "resolved") return resolved.full_name;
  const hint = proposal.args[slot] as { name?: unknown } | undefined;
  return typeof hint?.name === "string" && hint.name ? hint.name : fallback;
}

function fieldChanges(fields: unknown): string {
  if (!fields || typeof fields !== "object") return "";
  const parts = Object.entries(fields as Record<string, unknown>)
    .filter((entry): entry is [string, string] => typeof entry[1] === "string")
    .map(([key, value]) => (value.trim() ? `${fieldLabel(key)}: ${clip(value.trim())}` : `xoá ${fieldLabel(key)}`));
  return parts.join("; ");
}

export function proposalPreview(proposal: ScaAgentProposal, dossierById: (id: string) => ScaDossier | undefined): string {
  const args = proposal.args;
  const dossier = (key: string) => (typeof args[key] === "string" ? dossierById(args[key] as string) : undefined);
  const contact = slotName(proposal, "contact", typeof args.full_name === "string" ? args.full_name : "liên hệ này");
  switch (proposal.tool) {
    case "update_smart_profile":
      return `Cập nhật hồ sơ ${dossierLabel(dossier("dossier_id"))} — ${fieldChanges(args.fields)}`;
    case "create_smart_person":
      return `Thêm người mới vào Smart — ${fieldChanges(args.fields)}`;
    case "set_smart_favorite":
      return `${args.favorite === false ? "Bỏ yêu thích" : "Đánh dấu yêu thích"} ${dossierLabel(dossier("dossier_id"))}`;
    case "merge_smart_profiles":
      return `Gộp ${dossierLabel(dossier("drop_id"))} vào ${dossierLabel(dossier("keep_id"))} (hồ sơ gộp vào được cất vào lưu trữ)`;
    case "promote_to_smart":
      return `Đưa ${contact} vào Smart`;
    case "demote_from_smart":
      return `Đưa ${dossierLabel(dossier("dossier_id"))} ra khỏi Smart (hồ sơ vẫn ở Nguồn liên hệ)`;
    case "create_contact":
      return `Tạo liên hệ mới: ${[args.full_name, args.job_title, args.company, args.phone].filter((v) => typeof v === "string" && v).join(", ")}`;
    case "update_contact": {
      const changes = ["full_name", "job_title", "company", "phone", "email", "address", "notes"]
        .filter((key) => typeof args[key] === "string")
        .map((key) => `${key}: ${clip(String(args[key]))}`)
        .join("; ");
      return `Sửa liên hệ ${contact} — ${changes}`;
    }
    case "delete_contact":
      return `Xoá liên hệ ${contact}`;
    case "set_contact_visibility":
      return `Đổi ${contact} thành ${VISIBILITY[String(args.visibility)] ?? String(args.visibility)}`;
    case "add_tags":
      return `Gắn nhãn ${(Array.isArray(args.tags) ? args.tags : []).join(", ")} cho ${contact}`;
    case "set_notes":
      return `Ghi chú cho ${contact}: ${clip(String(args.notes ?? ""))}`;
    case "create_contact_note":
      return `Thêm ghi chú cho ${contact}: ${clip([args.title, args.content].filter(Boolean).join(" — "))}`;
    case "create_personal_note":
      return `Lưu vào Ghi chú (sidebar): ${clip([args.title, args.content].filter((value) => typeof value === "string" && value).join(" — "))}`;
    case "add_group_members":
      return `Thêm ${Array.isArray(args.members) ? args.members.length : 0} người vào nhóm`;
    case "create_relation":
      return `Thêm quan hệ ${slotName(proposal, "from")} – ${slotName(proposal, "to")}`;
    case "delete_relation":
      return "Xoá một mối quan hệ";
    case "create_follow_up":
      return `Nhắc liên hệ ${contact} ngày ${String(args.due_at ?? "")}`;
    case "complete_follow_up":
      return args.status === "cancelled" ? "Huỷ một follow-up" : "Đánh dấu một follow-up đã xong";
    case "log_interaction":
      return `Ghi ${INTERACTION[String(args.kind)] ?? "tương tác"} với ${contact}${args.content ? `: ${clip(String(args.content))}` : ""}`;
    case "resolve_duplicate":
      return `Gộp trùng: giữ ${slotName(proposal, "keep")}, gộp ${slotName(proposal, "drop")}`;
    case "ignore_duplicate":
      return `Bỏ qua cặp trùng ${slotName(proposal, "keep")} / ${slotName(proposal, "drop")}`;
    default:
      return proposal.preview;
  }
}
