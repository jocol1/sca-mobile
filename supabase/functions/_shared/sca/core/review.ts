import { SCA_DATED_KEYS, SCA_QUIET_KEYS, SCA_RETIRED_KEYS, SCA_REVIEW_TABS } from "../constants.ts";
import { SCA_IDENTITY_KEYS } from "../fieldInput.ts";
import { SCA_FIELD_KEYS, type ScaDraftField, type ScaFieldKey, type ScaKind, type ScaReviewField, type ScaSavedField, type ScaTabId } from "../types.ts";
import { tabForField } from "./parseDraft.ts";
import { POWER_SLOT_KEYS, readPowerNames } from "./powerMap.ts";

const FIELD_ORDER = new Map<ScaFieldKey, number>(SCA_FIELD_KEYS.map((key, index) => [key, index]));
const IDENTITY_KEY_SET = new Set<ScaFieldKey>(SCA_IDENTITY_KEYS);

function sortByFieldOrder<T extends { key: ScaFieldKey }>(fields: T[]): T[] {
  return [...fields].sort((left, right) => (FIELD_ORDER.get(left.key) ?? 99) - (FIELD_ORDER.get(right.key) ?? 99));
}

export function initialKept(kind: ScaKind): boolean {
  return kind !== "hypothesis";
}

export function toReviewFields(fields: ScaDraftField[]): ScaReviewField[] {
  const reviewed: ScaReviewField[] = fields.map((field) => ({
    ...field,
    kept: IDENTITY_KEY_SET.has(field.key) ? true : initialKept(field.kind),
  }));
  const have = new Set(reviewed.map((field) => field.key));
  const missing = [...SCA_IDENTITY_KEYS, ...POWER_SLOT_KEYS].filter((key) => !have.has(key)).map((key) => ({
    id: `fill-${key}`,
    key,
    value: "",
    kind: "fact" as const,
    excerpt: "",
    kept: true,
  }));
  return sortByFieldOrder([...missing, ...reviewed]);
}

/** Date stays on the first line so a saved history entry still reads in order. */
export function readHistoryEntry(value: string): { when: string; note: string } {
  if (!value.startsWith("Ngày: ")) return { when: "", note: value };
  const breakAt = value.indexOf("\n");
  if (breakAt === -1) return { when: value.slice("Ngày: ".length).trim(), note: "" };
  return {
    when: value.slice("Ngày: ".length, breakAt).trim(),
    note: value.slice(breakAt + 1),
  };
}

export function writeHistoryEntry(when: string, note: string): string {
  const date = when.trim().slice(0, 40);
  const combined = !date ? note : note ? `Ngày: ${date}\n${note}` : `Ngày: ${date}`;
  return combined.slice(0, 500);
}

export function blankHistoryField(id: string): ScaReviewField {
  return { id, key: "interaction", value: "", kind: "fact", excerpt: "", kept: true };
}

export function blankEventField(id: string, value = ""): ScaReviewField {
  return { id, key: "life_event", value, kind: "fact", excerpt: "", kept: true };
}

export function blankMentionedField(id: string): ScaReviewField {
  return { id, key: "mentioned", value: "", kind: "fact", excerpt: "", kept: true };
}

const REPEATABLE_KEYS = new Set<ScaFieldKey>(["link", "mentioned", ...SCA_DATED_KEYS]);

/** Fill the blank manual form from a saved dossier so the user can edit. */
export function fieldsFromSaved(saved: ScaSavedField[]): ScaReviewField[] {
  const fields = blankManualFields();
  const filledRepeat = new Set<ScaFieldKey>();
  for (const item of saved) {
    if (!REPEATABLE_KEYS.has(item.key)) {
      const row = fields.find((field) => field.key === item.key);
      if (row) {
        row.value = item.value;
        row.kind = item.kind;
        row.excerpt = item.excerpt;
        continue;
      }
      // Keys with no input of their own (legacy "above") are kept so saving never drops them.
    }
    if (!filledRepeat.has(item.key)) {
      const row = fields.find((field) => field.key === item.key);
      if (row) {
        row.value = item.value;
        row.kind = item.kind;
        row.excerpt = item.excerpt;
        filledRepeat.add(item.key);
        continue;
      }
    }
    // life_event has no blank row: without this its second saved line would overwrite the first.
    filledRepeat.add(item.key);
    fields.push({
      id: `saved-${item.key}-${fields.length}`,
      key: item.key,
      value: item.value,
      kind: item.kind,
      excerpt: item.excerpt,
      kept: true,
    });
  }
  return fields;
}

/** One empty fact per field, already kept, for typing into each tab. */
export function blankManualFields(): ScaReviewField[] {
  return SCA_FIELD_KEYS.filter((key) => key !== "above" && key !== "life_event" && !SCA_RETIRED_KEYS.has(key) && !SCA_QUIET_KEYS.has(key)).map((key) => ({
    id: `manual-${key}`,
    key,
    value: "",
    kind: "fact",
    excerpt: "",
    kept: true,
  }));
}

export type ScaReviewTab = {
  id: Exclude<ScaTabId, "source">;
  fields: ScaReviewField[];
};

/** Tabs that received at least one field, in reading order. */
export function groupReviewTabs(fields: ScaReviewField[]): ScaReviewTab[] {
  return SCA_REVIEW_TABS.map((id) => ({
    id,
    fields: sortByFieldOrder(fields.filter((field) => tabForField(field.key) === id)),
  })).filter((tab) => tab.fields.length > 0);
}

/** Fields the user kept, with a non-empty value. */
export function fieldsToSave(fields: ScaReviewField[]): ScaSavedField[] {
  return fields
    .filter((field) => field.kept && field.value.trim())
    .flatMap((field) => {
      const values = field.key === "mentioned" || field.key === "partner" ? readPowerNames(field.value) : [];
      const pieces = values.length ? values : [field.value.trim()];
      return pieces.map((value) => ({
        key: field.key === "partner" ? ("mentioned" as const) : field.key,
        value,
        kind: field.kind,
        excerpt: field.excerpt.trim(),
      }));
    });
}

export function displayNameFromFields(fields: ScaSavedField[], sourceText: string): string {
  const alias = fields.find((field) => field.key === "alias")?.value.trim();
  if (alias) return alias.slice(0, 120);
  const name = fields.find((field) => field.key === "full_name")?.value.trim();
  if (name) return name.slice(0, 120);
  const line =
    sourceText
      .trim()
      .split(/\n/)
      .map((row) => row.trim())
      .find((row) => row && !row.startsWith("source:")) ?? "";
  return (line || "Chưa rõ tên").slice(0, 120);
}

/** Phone/company/title/sector stay put; full_name may be promoted when the incoming name is richer. */
const MERGE_LOCKED_KEYS = new Set<ScaFieldKey>([...SCA_IDENTITY_KEYS, "phone", "birth_date", "company", "title", "sector"]);

function sameValue(left: string, right: string): boolean {
  return left.trim().toLowerCase() === right.trim().toLowerCase();
}

function nameTokens(value: string): string[] {
  return value
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .split(/\s+/)
    .filter(Boolean);
}

/** Incoming legal name should replace a shorter / nickname name. */
export function isRicherRealName(current: string, incoming: string): boolean {
  const now = nameTokens(current);
  const next = nameTokens(incoming);
  if (!now.length || !next.length || now.join(" ") === next.join(" ")) return false;
  if (next.length > now.length) return now.every((tok) => next.includes(tok)) || now.length <= 2;
  return now.every((tok) => next.includes(tok)) && next.join(" ").length > now.join(" ").length;
}

function promoteRealName(fields: ScaReviewField[], incoming: string): boolean {
  const name = fields.find((field) => field.key === "full_name");
  if (!name || !isRicherRealName(name.value, incoming)) return false;
  const old = name.value.trim();
  const alias = fields.find((field) => field.key === "alias");
  if (alias && old && !alias.value.trim() && !sameValue(old, incoming)) alias.value = old;
  name.value = incoming;
  name.kept = true;
  return true;
}

/**
 * Add an AI draft into the form being edited without losing what is there:
 * blanks get filled, link/interaction get new rows, other text is appended.
 * Identity stays put except a richer real name, which replaces the old one (old name → empty alias).
 * overwriteLocked: the user confirmed the preview — write identity/phone/company as shown.
 */
export function mergeExtracted(
  current: ScaReviewField[],
  drafted: ScaDraftField[],
  limits: { maxFields: number; maxValue: number; overwriteLocked?: boolean },
): { fields: ScaReviewField[]; added: number } {
  const fields = current.map((field) => ({ ...field }));
  let added = 0;
  for (const draft of drafted.flatMap((item) => {
    if (item.key !== "mentioned") return [item];
    const names = readPowerNames(item.value);
    return names.length > 1 ? names.map((value) => ({ ...item, value })) : [item];
  })) {
    const value = draft.value.trim();
    if (!value || draft.key === "above") continue;
    const sameKey = fields.filter((field) => field.key === draft.key);
    if (sameKey.some((field) => field.value.trim() && (sameValue(field.value, value) || field.value.includes(value)))) continue;
    const blank = sameKey.find((field) => !field.value.trim());
    if (blank) {
      Object.assign(blank, { value, kind: draft.kind, excerpt: draft.excerpt, kept: true });
      added += 1;
      continue;
    }
    if (REPEATABLE_KEYS.has(draft.key) || sameKey.length === 0) {
      if (fields.length >= limits.maxFields) continue;
      fields.push({ ...draft, id: `ai-${draft.key}-${fields.length}`, value, kept: true });
      added += 1;
      continue;
    }
    const row = sameKey[0];
    if (MERGE_LOCKED_KEYS.has(draft.key)) {
      if (limits.overwriteLocked) {
        row.value = value;
        row.kind = draft.kind;
        row.excerpt = draft.excerpt;
        row.kept = true;
        added += 1;
        continue;
      }
      if (draft.key === "full_name" && promoteRealName(fields, value)) added += 1;
      continue;
    }
    const separator = (POWER_SLOT_KEYS as readonly ScaFieldKey[]).includes(draft.key) ? ", " : "\n";
    const joined = `${row.value.trim()}${separator}${value}`;
    if (joined.length > limits.maxValue) continue;
    row.value = joined;
    added += 1;
  }
  return { fields, added };
}
