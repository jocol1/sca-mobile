import { SCA_FIELD_TAB, SCA_RETIRED_KEYS } from "../constants.ts";
import { SCA_FIELD_KEYS, type ScaFieldKey, type ScaSavedField } from "../types.ts";

const SKIP = new Set<ScaFieldKey>(["portrait", "strategy"]);

export type ScaShareRow = { key: ScaFieldKey; value: string };

/** Filled fields that can be copied out, one row per key (repeatable values joined). */
export function shareableFields(fields: readonly ScaSavedField[]): ScaShareRow[] {
  const byKey = new Map<ScaFieldKey, string[]>();
  for (const field of fields) {
    if (SCA_RETIRED_KEYS.has(field.key) || SKIP.has(field.key)) continue;
    const value = field.value.trim();
    if (!value) continue;
    const rows = byKey.get(field.key) ?? [];
    rows.push(value);
    byKey.set(field.key, rows);
  }
  return SCA_FIELD_KEYS.filter((key) => byKey.has(key)).map((key) => ({
    key,
    value: byKey.get(key)!.join("\n"),
  }));
}

/** Profile fields start ticked; the rest the user opts into. */
export function defaultShareKeys(rows: readonly ScaShareRow[]): ScaFieldKey[] {
  return rows.filter((row) => SCA_FIELD_TAB[row.key] === "profile").map((row) => row.key);
}

export function formatSharedFields(
  rows: readonly ScaShareRow[],
  keys: readonly ScaFieldKey[],
  labelOf: (key: ScaFieldKey) => string,
): string {
  const wanted = new Set(keys);
  return rows
    .filter((row) => wanted.has(row.key))
    .map((row) => `${labelOf(row.key)}: ${row.value}`)
    .join("\n");
}
