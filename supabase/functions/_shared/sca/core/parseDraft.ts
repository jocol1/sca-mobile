import { SCA_EXCERPT_MAX, SCA_FIELD_MAX, SCA_FIELD_TAB, SCA_VALUE_MAX } from "../constants.ts";
import { SCA_FIELD_KEYS, SCA_KINDS, type ScaDraftField, type ScaFieldKey, type ScaKind } from "../types.ts";
import { extractCompleteObjects, extractJson } from "./extractJson.ts";
import { readPowerNames } from "./powerMap.ts";

const KEY_SET = new Set<string>(SCA_FIELD_KEYS);
const KIND_SET = new Set<string>(SCA_KINDS);

const KEY_ALIASES: Record<string, ScaFieldKey> = {
  name: "full_name",
  fullname: "full_name",
  ho_ten: "full_name",
  ten: "full_name",
  bi_danh: "alias",
  bidanh: "alias",
  biet_danh: "alias",
  nickname: "alias",
  aka: "alias",
  ten_thuong_goi: "alias",
  sdt: "phone",
  dien_thoai: "phone",
  cong_ty: "company",
  chuc_vu: "title",
  mang: "sector",
  linh_vuc: "sector",
  nguoi_gioi_thieu: "introducer",
  quyet_dinh: "approver",
  decider: "approver",
  kinh_trong: "respected",
  co_van: "advisor",
  loi_ich_gan: "aligned",
  aligned_interest: "aligned",
  canh_tranh: "rival",
  bat_dong: "rival",
  tin_cay: "trusted",
  co_hoi: "opportunity",
  vi_the: "position",
  nang_luc: "capability",
  thanh_tuu: "achievement",
  tu_duy: "thinking",
  khi_chat: "temperament",
  giao_tiep: "communication",
  ra_quyet_dinh: "decision_style",
  dong_luc: "driver",
  nguon_quyen_luc: "power_source",
  doi_tac: "mentioned",
  niem_tin: "trust_building",
  cam_ket: "interaction",
  han: "interaction",
};

function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

function fieldList(raw: unknown): unknown[] {
  if (Array.isArray(raw)) return raw;
  const obj = asRecord(raw);
  if (!obj) return [];
  if (Array.isArray(obj.fields)) return obj.fields;
  if (Array.isArray(obj.items)) return obj.items;
  return [];
}

function normalizeKey(value: unknown): ScaFieldKey | null {
  if (typeof value !== "string") return null;
  const key = value.trim().toLowerCase().replace(/\s+/g, "_");
  // Promises and deadlines are history entries now.
  if (key === "commitment" || key === "deadline") return "interaction";
  // "Người quanh họ" / "Đối tác" are gone; anyone else named is a person mentioned.
  if (key === "link" || key === "partner") return "mentioned";
  if (KEY_SET.has(key)) return key as ScaFieldKey;
  return KEY_ALIASES[key] ?? null;
}

function normalizeKind(value: unknown): ScaKind {
  if (typeof value === "string" && KIND_SET.has(value.trim().toLowerCase())) {
    return value.trim().toLowerCase() as ScaKind;
  }
  return "hypothesis";
}

function clip(value: unknown, max: number): string {
  if (typeof value === "number" || typeof value === "boolean") return String(value).slice(0, max);
  if (typeof value !== "string") return "";
  return value.trim().slice(0, max);
}

/** Parse a model reply into draft fields. Unknown keys and blank values are dropped. */
export function parseDraft(raw: unknown): ScaDraftField[] {
  const payload = typeof raw === "string" ? extractJson(raw) : raw;
  let items = fieldList(payload);
  // A reply cut off by the token limit does not parse as a whole; keep the fields it finished.
  if (items.length === 0 && typeof raw === "string") items = extractCompleteObjects(raw);
  const out: ScaDraftField[] = [];
  const seen = new Set<string>();
  for (const item of items) {
    const row = asRecord(item);
    if (!row) continue;
    const key = normalizeKey(row.key ?? row.field);
    const value = clip(row.value, SCA_VALUE_MAX);
    if (!key || !value) continue;
    const pieces = key === "mentioned" ? readPowerNames(value) : [value];
    const kind = normalizeKind(row.kind);
    const excerpt = clip(row.excerpt ?? row.quote, SCA_EXCERPT_MAX);
    for (const piece of pieces.length ? pieces : [value]) {
      const dedupe = `${key}|${piece.toLowerCase()}`;
      if (seen.has(dedupe)) continue;
      seen.add(dedupe);
      out.push({ id: `field-${out.length + 1}`, key, value: piece, kind, excerpt });
      if (out.length >= SCA_FIELD_MAX) break;
    }
    if (out.length >= SCA_FIELD_MAX) break;
  }
  return out;
}

export function tabForField(key: ScaFieldKey) {
  return SCA_FIELD_TAB[key];
}
