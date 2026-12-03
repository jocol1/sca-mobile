import type { ScaDossier, ScaFieldKey, ScaListFilter, ScaSavedField } from "./types";
import { SCA_FIELD_MAX, SCA_VALUE_MAX } from "./types";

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

export function dossierMatchesQuery(dossier: ScaDossier, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  const meta = dossierMeta(dossier);
  return [dossier.displayName, meta.alias, meta.phone, meta.title, meta.company, meta.sector, fieldValue(dossier, "birth_date")].some(
    (value) => value.toLowerCase().includes(q),
  );
}

const RECENT_MS = 14 * 24 * 60 * 60 * 1000;

export function dossierMatchesListFilter(dossier: ScaDossier, filter: ScaListFilter, nowMs = Date.now()): boolean {
  if (filter === "all") return true;
  if (filter === "recent") {
    const created = Date.parse(dossier.createdAt);
    return Number.isFinite(created) && nowMs - created <= RECENT_MS;
  }
  if (filter === "company") return Boolean(dossierMeta(dossier).company);
  if (filter === "favorite") return dossier.isFavorite === true;
  return false;
}

export function sortDossiers(list: readonly ScaDossier[]): ScaDossier[] {
  return [...list].sort((left, right) => {
    const pinLeft = left.pinnedAt ? Date.parse(left.pinnedAt) : 0;
    const pinRight = right.pinnedAt ? Date.parse(right.pinnedAt) : 0;
    if (pinLeft !== pinRight) return pinRight - pinLeft;
    return (Date.parse(right.createdAt) || 0) - (Date.parse(left.createdAt) || 0);
  });
}

export function hasRequiredIdentity(fields: { key: ScaFieldKey; value: string }[]): boolean {
  return fields.some((field) => (field.key === "alias" || field.key === "full_name") && field.value.trim().length > 0);
}

export function setField(fields: ScaSavedField[], key: ScaFieldKey, raw: string): ScaSavedField[] {
  const value = raw.trim().slice(0, SCA_VALUE_MAX);
  const index = fields.findIndex((field) => field.key === key);
  if (index >= 0) {
    if (!value) return fields.filter((_, i) => i !== index);
    return fields.map((field, i) => (i === index ? { ...field, value, kind: "fact", excerpt: "" } : field));
  }
  if (!value || fields.length >= SCA_FIELD_MAX) return fields;
  return [...fields, { key, value, kind: "fact", excerpt: "" }];
}

export function fieldsFromValues(values: Partial<Record<string, string>>): ScaSavedField[] {
  let fields: ScaSavedField[] = [];
  for (const [key, raw] of Object.entries(values)) {
    if (!raw) continue;
    fields = setField(fields, key as ScaFieldKey, raw);
  }
  return fields;
}

export function scanDraftToNote(draft: Record<string, string | undefined>): string {
  const line = (label: string, value?: string) => {
    const text = value?.trim();
    return text ? `${label}: ${text}` : null;
  };
  return [
    line("Họ tên", draft.full_name),
    line("Bí danh", draft.nickname),
    line("Chức vụ", draft.job_title),
    line("Công ty", draft.company),
    line("Phòng ban", draft.department),
    line("Mảng", draft.industry ?? draft.expertise),
    line("Điện thoại", draft.phone),
    line("Email", draft.email),
    line("Thành phố", draft.city),
    draft.notes?.trim() || null,
    draft.ocrText?.trim() || draft.summary?.trim() || null,
  ]
    .filter((row): row is string => Boolean(row))
    .join("\n");
}
