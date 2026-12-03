import type { ScaSavedField } from "./types";

/** Gộp field AI vào hồ sơ sẵn có: field mới ghi đè cùng key; key cũ giữ nếu AI không trả. */
export function mergeDraftIntoFields(
  existing: ScaSavedField[],
  draft: ScaSavedField[],
): ScaSavedField[] {
  const map = new Map<string, ScaSavedField>();
  for (const f of existing) {
    if (!f.value.trim()) continue;
    map.set(f.key, f);
  }
  for (const f of draft) {
    if (!f.value.trim()) continue;
    map.set(f.key, { key: f.key, value: f.value.trim(), kind: f.kind, excerpt: f.excerpt });
  }
  return [...map.values()];
}
