import { SCA_SOURCE_MAX, SCA_VALUE_MAX } from "../constants.ts";
import { hasRequiredIdentity } from "../fieldInput.ts";
import type { ScaFieldKey, ScaSavedField } from "../types.ts";

export type DirectoryIdentity = {
  source: string;
  source_ref: string;
  full_name?: string | null;
  nickname?: string | null;
  phone?: string | null;
  company?: string | null;
  job_title?: string | null;
  industry?: string | null;
  sectors?: string[] | null;
  notes?: string | null;
  email?: string | null;
};

export function contactSourceKey(source: string, sourceRef: string): string {
  return `${source}:${sourceRef}`;
}

export function splitSourceKey(key: string): { source: string; source_ref: string } | null {
  const colon = key.indexOf(":");
  if (colon <= 0) return null;
  const source = key.slice(0, colon);
  const source_ref = key.slice(colon + 1).trim();
  if (!source_ref) return null;
  return { source, source_ref };
}

export function readSourceKey(sourceText: string): string | null {
  const line = sourceText.trim().split("\n")[0]?.trim() ?? "";
  if (!line.startsWith("source:")) return null;
  const key = line.slice("source:".length).trim();
  return key || null;
}

export function wrapSourceText(sourceKey: string, body: string): string {
  const note = body.trim() || sourceKey;
  return `source:${sourceKey}\n${note}`.slice(0, SCA_SOURCE_MAX);
}

function fact(key: ScaFieldKey, value: string | null | undefined): ScaSavedField | null {
  const trimmed = value?.trim() ?? "";
  if (!trimmed) return null;
  return { key, value: trimmed.slice(0, SCA_VALUE_MAX), kind: "fact", excerpt: "" };
}

/** Mobile first; landline only when the source contact has no mobile. */
export function phoneFromSourceRow(row: { phone?: string | null; phone_landline?: string | null } | null | undefined): string {
  return (row?.phone ?? "").trim() || (row?.phone_landline ?? "").trim();
}

export function fieldsFromDirectoryRow(row: DirectoryIdentity): ScaSavedField[] {
  const sector = row.industry?.trim() || (row.sectors ?? []).map((item) => item.trim()).find(Boolean) || "";
  const noteParts = [row.notes?.trim(), row.email?.trim() ? `Email: ${row.email.trim()}` : ""].filter(Boolean);
  return [
    fact("alias", row.nickname),
    fact("full_name", row.full_name),
    fact("phone", phoneFromSourceRow(row)),
    fact("company", row.company),
    fact("title", row.job_title),
    fact("sector", sector),
    fact("personal_note", noteParts.join("\n")),
  ].filter((field): field is ScaSavedField => Boolean(field));
}

export function draftFromDirectoryRow(row: DirectoryIdentity): { sourceText: string; fields: ScaSavedField[] } | null {
  const fields = fieldsFromDirectoryRow(row);
  if (!hasRequiredIdentity(fields)) return null;
  return {
    sourceText: wrapSourceText(contactSourceKey(row.source, row.source_ref), row.notes ?? row.full_name ?? ""),
    fields,
  };
}
