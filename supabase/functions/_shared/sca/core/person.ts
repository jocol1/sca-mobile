import { SCA_SOURCE_MAX, SCA_VALUE_MAX } from "../constants.ts";
import type { ScaDossier, ScaFieldKey, ScaSavedField } from "../types.ts";

export function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export type DossierMeta = {
  alias: string;
  phone: string;
  title: string;
  company: string;
  sector: string;
};

function fieldValue(dossier: ScaDossier, key: ScaFieldKey): string {
  const value = dossier.fields?.find((field) => field.key === key)?.value;
  return typeof value === "string" ? value.trim() : "";
}

export function dossierMeta(dossier: ScaDossier): DossierMeta {
  return {
    alias: fieldValue(dossier, "alias"),
    phone: fieldValue(dossier, "phone"),
    title: fieldValue(dossier, "title"),
    company: fieldValue(dossier, "company"),
    sector: fieldValue(dossier, "sector"),
  };
}

export function nameWithAlias(name: string, alias: string): string {
  const person = name.trim();
  const aka = alias.trim();
  if (person && aka && aka.toLowerCase() !== person.toLowerCase()) return `${aka} (${person})`;
  return aka || person;
}

export function dossierHeadline(dossier: ScaDossier): string {
  return nameWithAlias(fieldValue(dossier, "full_name") || dossier.displayName, fieldValue(dossier, "alias"));
}

export function dossierSubtitle(meta: DossierMeta): string {
  return [meta.title, meta.company].filter(Boolean).join(" · ");
}

/** https://zalo.me/<number> opens a Zalo chat from the phone; null when the number has too few digits. */
export function zaloHref(phone: string): string | null {
  const digits = phone.replace(/[^\d]/g, "");
  return digits.length >= 8 ? `https://zalo.me/${digits}` : null;
}

/** Same shape as sca_norm_phone: digits, 84… → 0…, skip junk. */
export function chatPhoneOf(phone: string): string | null {
  const digits = phone.replace(/[^\d]/g, "");
  if (digits.length < 8) return null;
  if (digits.startsWith("84") && digits.length >= 10) return `0${digits.slice(2)}`;
  return digits;
}

/** Ready-to-paste intro of a person (name, role, phone, sector). The introducer is left out on purpose. */
export function dossierShareText(dossier: ScaDossier, phoneLabel: string, sectorLabel: string): string {
  const meta = dossierMeta(dossier);
  return [
    dossierHeadline(dossier),
    dossierSubtitle(meta),
    meta.phone && `${phoneLabel}: ${meta.phone}`,
    meta.sector && `${sectorLabel}: ${meta.sector}`,
  ]
    .filter(Boolean)
    .join("\n");
}

const COPY_MARK = " (bản sao)";

/** A new-contact payload: same fields, name marked as a copy, no link back to Contact Sources. */
export function duplicateSaveInput(dossier: ScaDossier): { sourceText: string; fields: ScaSavedField[] } {
  const hasAlias = dossier.fields.some((field) => field.key === "alias" && field.value.trim());
  const fields = dossier.fields.map((field) => {
    if (hasAlias && field.key === "alias" && field.value.trim()) {
      return { ...field, value: `${field.value.trim()}${COPY_MARK}`.slice(0, SCA_VALUE_MAX) };
    }
    if (!hasAlias && field.key === "full_name" && field.value.trim()) {
      return { ...field, value: `${field.value.trim()}${COPY_MARK}`.slice(0, SCA_VALUE_MAX) };
    }
    return field;
  });
  const rest = dossier.sourceText.replace(/^source:[^\n]*\n?/, "").trim();
  const sourceText = (rest || dossierHeadline({ ...dossier, fields }) || "Bản sao").slice(0, SCA_SOURCE_MAX);
  return { sourceText, fields };
}

export function dossierMatchesQuery(dossier: ScaDossier, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  const meta = dossierMeta(dossier);
  return [dossier.displayName, meta.alias, meta.phone, meta.title, meta.company, meta.sector, fieldValue(dossier, "birth_date")].some((value) =>
    value.toLowerCase().includes(q),
  );
}

export function dossierListNames(dossier: ScaDossier): { primary: string; secondary: string } {
  const full = fieldValue(dossier, "full_name") || dossier.displayName.trim();
  const alias = fieldValue(dossier, "alias");
  if (alias && full && alias.toLowerCase() !== full.toLowerCase()) return { primary: alias, secondary: full };
  return { primary: alias || full, secondary: "" };
}

export const SCA_LIST_FILTERS = ["all", "recent", "favorite", "company"] as const;
export type ScaListFilter = (typeof SCA_LIST_FILTERS)[number];

const RECENT_MS = 14 * 24 * 60 * 60 * 1000;

export function dossierMatchesListFilter(
  dossier: ScaDossier,
  filter: ScaListFilter,
  nowMs = Date.now(),
): boolean {
  if (filter === "all") return true;
  if (filter === "recent") {
    const created = Date.parse(dossier.createdAt);
    return Number.isFinite(created) && nowMs - created <= RECENT_MS;
  }
  if (filter === "company") return Boolean(dossierMeta(dossier).company);
  if (filter === "favorite") return dossier.isFavorite === true;
  return false;
}

/** Pinned people first (latest pin on top), then newest created. */
export function sortDossiers(list: readonly ScaDossier[]): ScaDossier[] {
  return [...list].sort((left, right) => {
    const pinLeft = left.pinnedAt ? Date.parse(left.pinnedAt) : 0;
    const pinRight = right.pinnedAt ? Date.parse(right.pinnedAt) : 0;
    if (pinLeft !== pinRight) return pinRight - pinLeft;
    return (Date.parse(right.createdAt) || 0) - (Date.parse(left.createdAt) || 0);
  });
}

/**
 * Same person even when one spelling has Ông/Bà/Anh/Chị or a parenthetical
 * ("Ông Lê Minh Tuấn (Chú ruột, có trong Smart Contact)" = "Ông Lê Minh Tuấn").
 */
const HONORIFIC = /^(ông|bà|anh|chị|cô|chú|bác|em|thầy|dì|cậu|mợ|thím|cụ)\s+/u;

export function corePersonName(name: string): string {
  let value = name
    .normalize("NFC")
    // "Chị Trần Thị Hiền - GĐ Khối QTVH": what follows the dash is about the person, not their name.
    .replace(/\s+[-–—]\s+[\s\S]*$/, "")
    .replace(/\([^)]*\)/g, " ")
    .replace(/\[[^\]]*\]/g, " ")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");
  for (let i = 0; i < 3; i++) {
    const next = value.replace(HONORIFIC, "");
    if (next === value) break;
    value = next;
  }
  return value.trim();
}

function sameName(left: string, right: string): boolean {
  const a = corePersonName(left);
  const b = corePersonName(right);
  return Boolean(a) && a === b;
}

function dossierNameList(dossier: ScaDossier): string[] {
  return [dossier.displayName, ...dossier.fields.filter((field) => field.key === "full_name" || field.key === "alias").map((field) => field.value)];
}

/** Drop " — sếp" / " - trợ lý" that AI often appends to a name. */
function nameWithoutRole(name: string): string {
  return name.split(/\s+[—–\-]\s+/)[0]?.trim() || name.trim();
}

function isExactDossierName(dossier: ScaDossier, name: string): boolean {
  const head = nameWithoutRole(name);
  return dossierNameList(dossier).some((candidate) => sameName(candidate, name) || sameName(candidate, head));
}

/** An SCA person already saved under this name or alias (power-map names → "open" instead of creating a duplicate). */
export function findDossierByName(dossiers: ScaDossier[], name: string): ScaDossier | undefined {
  return dossiers.find((dossier) => isExactDossierName(dossier, name));
}

function isUniqueSuffixMatch(core: string): boolean {
  const tokens = core.split(" ").filter(Boolean);
  return tokens.length >= 2 || core.length >= 8;
}

/**
 * Like findDossierByName, then a unique longer-name match ("Văn Phú" → "Nguyễn Văn Phú")
 * so the network can mark someone already in Smart without the user picking them again.
 */
export function matchKnownPerson(dossiers: ScaDossier[], name: string): ScaDossier | undefined {
  const exact = findDossierByName(dossiers, name);
  if (exact) return exact;
  const core = corePersonName(nameWithoutRole(name));
  if (!core || !isUniqueSuffixMatch(core)) return undefined;
  const hits = dossiers.filter((dossier) =>
    dossierNameList(dossier)
      .map(corePersonName)
      .filter(Boolean)
      .some((candidate) => candidate === core || candidate.endsWith(` ${core}`)),
  );
  return hits.length === 1 ? hits[0] : undefined;
}

/** Name stored on the power map so matchKnownPerson / findDossierByName still hit. */
export function mapNameOf(dossier: ScaDossier): string {
  return (fieldValue(dossier, "full_name") || dossier.displayName).trim();
}

/** Directory line for the extract prompt: "Nguyễn Văn Phú (A Phú)". */
export function knownPeopleDirectory(dossiers: ScaDossier[], exclude: string[] = [], limit = 50): string[] {
  const skip = new Set(exclude.map(corePersonName).filter(Boolean));
  const lines: string[] = [];
  for (const dossier of dossiers) {
    const full = mapNameOf(dossier);
    const alias = fieldValue(dossier, "alias");
    if (!full || skip.has(corePersonName(full))) continue;
    lines.push(alias && corePersonName(alias) !== corePersonName(full) ? `${full} (alias: ${alias})` : full);
    if (lines.length >= limit) break;
  }
  return lines;
}

/** https://wa.me/84… opens WhatsApp on the number (country code, no leading 0); null when too short. */
export function whatsappHref(phone: string): string | null {
  const local = chatPhoneOf(phone);
  if (!local) return null;
  return `https://wa.me/${local.startsWith("0") ? `84${local.slice(1)}` : local}`;
}

/** The ways a Vietnamese number is written on web pages: 0901234567, +84901234567, 0901 234 567. */
export function phoneSpellings(phone: string): string[] {
  const local = chatPhoneOf(phone);
  if (!local?.startsWith("0") || local.length < 10) return local ? [local] : [];
  const rest = local.slice(1);
  return [local, `+84${rest}`, `${local.slice(0, 4)} ${local.slice(4, 7)} ${local.slice(7)}`];
}
