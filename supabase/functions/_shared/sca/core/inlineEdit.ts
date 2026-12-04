import { SCA_DATED_KEYS, SCA_FIELD_MAX, SCA_FIELD_TAB, SCA_QUIET_KEYS, SCA_RETIRED_KEYS, scaValueMaxOf } from "../constants.ts";
import type { ScaFieldKey, ScaKind, ScaSavedField, ScaTabId } from "../types.ts";
import { isPowerMapKey, readPowerNames } from "./powerMap.ts";

/** One editable line in the view screen: an existing field (by its index in dossier.fields) or a blank one to add. */
export type ScaInlineRow = { key: ScaFieldKey; index: number | null; value: string; kind?: ScaKind; excerpt?: string };

/**
 * "Thông tin cơ bản" at the top of the profile tab (same block as "Thêm Contact"), edited there.
 * Introducer also stays on the power map in the relations tab.
 */
export const SCA_CARD_KEYS: ScaFieldKey[] = ["alias", "full_name", "phone", "birth_date", "company", "title", "introducer", "sector", "hometown"];

/** Fields with their own display (power map, mentioned tab) or no longer used are not leftover rows. */
function inlineKey(key: ScaFieldKey, tab: ScaTabId): boolean {
  if (SCA_FIELD_TAB[key] !== tab || SCA_RETIRED_KEYS.has(key)) return false;
  if (isPowerMapKey(key) || key === "link" || key === "mentioned") return false;
  if (tab === "history" && key === "interaction") return false;
  if (tab === "library" && key === "life_event") return false;
  if (tab === "strategy") return false;
  if (tab === "profile" && (SCA_CARD_KEYS.includes(key) || key === "portrait" || key === "personal_note" || key === "strength" || key === "risk" || key === "position" || key === "capability" || key === "experience" || key === "achievement")) {
    return false;
  }
  return true;
}

/**
 * Every field of the tab as a row: filled values each get their own row, untouched keys get one blank row,
 * and history always ends with a blank row for the next entry.
 */
export function inlineRows(fields: ScaSavedField[], tab: ScaTabId): ScaInlineRow[] {
  const keys = (Object.keys(SCA_FIELD_TAB) as ScaFieldKey[]).filter((key) => inlineKey(key, tab));
  const rows: ScaInlineRow[] = [];
  for (const key of keys) {
    const filled = fields
      .map((field, index) => ({ field, index }))
      .filter(({ field }) => field.key === key && field.value.trim());
    for (const { field, index } of filled) rows.push({ key, index, value: field.value, kind: field.kind, excerpt: field.excerpt });
    // Older criteria are only shown when already filled; nothing new is asked for them.
    if (SCA_QUIET_KEYS.has(key)) continue;
    // Dated keys (history, priorities) always end with a blank row to add the next entry.
    if (filled.length === 0 || SCA_DATED_KEYS.has(key)) rows.push({ key, index: null, value: "" });
  }
  return rows;
}

function peopleIn(value: string): string[] {
  const names = readPowerNames(value);
  return names.length ? names : value.trim() ? [value.trim()] : [];
}

function asMentioned(value: string, kind: ScaKind = "fact", excerpt = ""): ScaSavedField {
  return { key: "mentioned", value: value.slice(0, scaValueMaxOf("mentioned")), kind, excerpt };
}

/** Filled "Người được nhắc" rows plus a blank one to add the next person. Old "Đối tác" values show here too. A pasted list is one person per line. */
export function mentionedRows(fields: ScaSavedField[]): ScaInlineRow[] {
  const rows: ScaInlineRow[] = [];
  fields.forEach((field, index) => {
    if ((field.key !== "mentioned" && field.key !== "partner") || !field.value.trim()) return;
    for (const value of peopleIn(field.value)) {
      rows.push({ key: "mentioned", index, value, kind: field.kind, excerpt: field.excerpt });
    }
  });
  rows.push({ key: "mentioned", index: null, value: "" });
  return rows;
}

/** Set one field: replace it, drop it when emptied, or add it when it was blank. Edited values count as facts. */
export function editFieldAt(fields: ScaSavedField[], row: Pick<ScaInlineRow, "key" | "index">, raw: string): ScaSavedField[] {
  const max = scaValueMaxOf(row.key);
  const value = raw.trim().slice(0, max);
  if (row.index !== null) {
    if (!value) return fields.filter((_, index) => index !== row.index);
    return fields.map((field, index) => (index === row.index ? { ...field, value, kind: "fact", excerpt: "" } : field));
  }
  if (!value || fields.length >= SCA_FIELD_MAX) return fields;
  return [...fields, { key: row.key, value, kind: "fact", excerpt: "" }];
}

/** Add / change / drop one mentioned person. A list pasted into one box becomes one field per person. */
export function editMentionedAt(fields: ScaSavedField[], row: Pick<ScaInlineRow, "index" | "value">, raw: string): ScaSavedField[] {
  const incoming = peopleIn(raw);
  if (row.index === null) {
    const added = incoming.map((value) => asMentioned(value));
    return added.length ? [...fields, ...added].slice(0, SCA_FIELD_MAX) : fields;
  }
  const field = fields[row.index];
  if (!field || (field.key !== "mentioned" && field.key !== "partner")) return editFieldAt(fields, { key: "mentioned", index: row.index }, raw);
  const current = peopleIn(field.value);
  const at = current.findIndex((item) => item === row.value);
  const next = at < 0 ? incoming : [...current.slice(0, at), ...incoming, ...current.slice(at + 1)];
  if (next.length === 0) return fields.filter((_, index) => index !== row.index);
  const first = asMentioned(next[0]!, field.kind, field.excerpt);
  const rest = next.slice(1).map((value) => asMentioned(value));
  return [...fields.slice(0, row.index), first, ...rest, ...fields.slice(row.index + 1)].slice(0, SCA_FIELD_MAX);
}

/** The identity card edits several single-value keys at once. */
export function editCardFields(fields: ScaSavedField[], values: Partial<Record<ScaFieldKey, string>>): ScaSavedField[] {
  let next = fields;
  for (const [key, value] of Object.entries(values) as [ScaFieldKey, string][]) {
    const index = next.findIndex((field) => field.key === key);
    next = editFieldAt(next, { key, index: index >= 0 ? index : null }, value);
  }
  return next;
}
