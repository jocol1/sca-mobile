import { SCA_VALUE_MAX } from "../constants.ts";
import { corePersonName, mapNameOf, matchKnownPerson } from "./person.ts";
import type { ScaDossier, ScaFieldKey } from "../types.ts";

export const POWER_SLOT_KEYS = [
  "approver",
  "respected",
  "advisor",
  "aligned",
  "introducer",
  "rival",
  "trusted",
  "influences",
] as const;

export type PowerSlotKey = (typeof POWER_SLOT_KEYS)[number];

/** Legacy "ai đứng trên" still counts as decision power on the map. */
export const POWER_SLOT_EXTRAS: Partial<Record<PowerSlotKey, ScaFieldKey[]>> = {
  approver: ["above"],
};

export type PowerMapNode = { key: PowerSlotKey; x: number; y: number };

/** Seven nodes on a ring around the person at (50, 50). Units are percent. */
export function powerMapLayout(radius = 36): PowerMapNode[] {
  const step = (2 * Math.PI) / POWER_SLOT_KEYS.length;
  return POWER_SLOT_KEYS.map((key, index) => {
    const angle = -Math.PI / 2 + index * step;
    return {
      key,
      x: 50 + radius * Math.cos(angle),
      y: 50 + radius * Math.sin(angle),
    };
  });
}

const SLOT_SET = new Set<string>(POWER_SLOT_KEYS);
const EXTRA_SET = new Set<ScaFieldKey>(Object.values(POWER_SLOT_EXTRAS).flat());

export function isPowerMapKey(key: ScaFieldKey): boolean {
  return SLOT_SET.has(key) || EXTRA_SET.has(key);
}

export function isPowerSlotKey(key: string): key is PowerSlotKey {
  return SLOT_SET.has(key);
}

/** Commas outside (…) split people; commas inside a note stay with that person. */
function splitListedNames(row: string): string[] {
  const parts: string[] = [];
  let buf = "";
  let depth = 0;
  for (const ch of row) {
    if (ch === "(") depth += 1;
    else if (ch === ")" && depth > 0) depth -= 1;
    if (depth === 0 && (ch === "," || ch === "，" || ch === ";")) {
      if (buf.trim()) parts.push(buf.trim());
      buf = "";
      continue;
    }
    buf += ch;
  }
  if (buf.trim()) parts.push(buf.trim());
  return glueDescriptions(parts);
}

/** "A …", "Anh …", "Ông …", "LS …": a piece that opens like this is a person. */
const PERSON_LEAD = /^(?:a|anh|chị|c|em|e|ông|bà|cô|chú|bác|cậu|dì|mr|mrs|ms|sếp|ls|luật sư|gđ|tgđ|pgđ|giám đốc|chủ tịch|bs|bác sĩ|ts|ths)(?:\s|\.)/i;

/**
 * A slot sometimes holds one sentence about a person ("A Cảnh (Nguyễn Thắng Cảnh), quê Q. Liên Chiểu, Đà Nẵng, làm cho thuê
 * kho bãi"). A piece that starts lower-case describes the person before it, and so do the capitalised places that follow such
 * a description ("Đà Nẵng") — unless the piece opens like a person ("Anh B") or is a full name (three capitalised words).
 */
function glueDescriptions(parts: string[]): string[] {
  const out: string[] = [];
  let describing = false;
  for (const part of parts) {
    const first = part.charAt(0);
    const lower = first !== first.toUpperCase() && first === first.toLowerCase();
    const words = part.replace(/\(.*\)/g, "").trim().split(/\s+/);
    const fullName = words.length >= 3 && words.every((word) => /^\p{Lu}/u.test(word));
    const person = PERSON_LEAD.test(part) || part.includes("(") || fullName;
    if (out.length > 0 && (lower || (describing && !person))) {
      out[out.length - 1] = `${out[out.length - 1]}, ${part}`;
      describing = true;
      continue;
    }
    out.push(part);
    describing = false;
  }
  return out;
}

/**
 * "Anh Nguyễn Thắng Cảnh - Sinh năm 1979, quê Q. Liên Chiểu, Đà Nẵng; đang ở Quận 7": how the AI writes one person (name, dash,
 * what is known). Such a line is one person whatever commas and semicolons its description holds.
 */
const NAMED_LINE = /^([^,;()\n]{2,60}?)\s+[-–—]\s+(\S[\s\S]*)$/;

/**
 * A description can carry a second person written the same way: "…, Nhà Bè, Vợ chồng Vũ CAGT Nam Sài Gòn - Vợ làm Phường Tân
 * Mỹ". After a comma, a capitalised piece followed by " - " starts a new person.
 */
function splitEmbeddedPeople(line: string): string[] {
  return line.split(/[,;]\s*(?=\p{Lu}[^,;()\n]{1,60}?\s[-–—]\s)/u).map((part) => part.trim()).filter(Boolean);
}

export function readPowerNames(value: string): string[] {
  return value
    .split("\n")
    .map((line) => line.trim())
    .flatMap((line) => (NAMED_LINE.test(line) ? splitEmbeddedPeople(line) : splitListedNames(line)))
    .map((row) => row.trim())
    .filter(Boolean);
}

/** One entry as name + what was said about them: "Tên - mô tả" (the AI's form) or "Tên, mô tả". */
export function splitPersonEntry(entry: string): { name: string; said: string } {
  const text = entry.trim();
  const named = NAMED_LINE.exec(text);
  if (named) return { name: named[1]!.trim(), said: named[2]!.trim() };
  let depth = 0;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === "(") depth += 1;
    else if (ch === ")" && depth > 0) depth -= 1;
    else if (ch === "," && depth === 0) return { name: text.slice(0, i).trim(), said: text.slice(i + 1).trim() };
  }
  // "Bùi Quốc Dũng (Kế toán trưởng - bạn quen lâu năm)": the parentheses are a note, not an alias.
  const wrapped = /^(.*?)\s*\(([^()]*)\)\s*$/.exec(text);
  if (wrapped) {
    const outer = wrapped[1]!.trim();
    const inner = wrapped[2]!.trim();
    if (outer && inner && /[-–—,]/.test(inner)) return { name: outer, said: inner };
  }
  return { name: text, said: "" };
}

/** "Kế toán trưởng - bạn quen lâu năm" → chức vụ + phần còn lại. No dash: nothing is a title. */
export function roleFromSaid(said: string): { title: string; rest: string } {
  const text = said.trim();
  const match = /^(.*?)\s+[-–—]\s+(.*)$/.exec(text);
  if (!match) return { title: "", rest: text };
  const title = match[1]!.trim();
  const rest = match[2]!.trim();
  if (!title) return { title: "", rest: text };
  return { title, rest };
}

export function uniquePowerNames(names: string[]): string[] {
  const unique: string[] = [];
  for (const name of names.map((row) => row.trim()).filter(Boolean)) {
    const key = corePersonName(name);
    if (!key) continue;
    const at = unique.findIndex((item) => corePersonName(item) === key);
    if (at < 0) unique.push(name);
    else if (name.length > unique[at]!.length) unique[at] = name;
  }
  return unique;
}

export function writePowerNames(names: string[]): string {
  return uniquePowerNames(names).join("\n").slice(0, SCA_VALUE_MAX);
}

/** Append a person to a ring slot. Same name in that slot is left as-is. */
export function addNameToPowerSlot<T extends { key: string; value: string }>(
  fields: readonly T[],
  slot: PowerSlotKey,
  name: string,
): T[] {
  const trimmed = name.trim();
  if (!trimmed) return fields as T[];
  const current = namesForSlot(
    fields.map((field) => ({ key: field.key as ScaFieldKey, value: field.value })),
    slot,
  );
  if (current.some((item) => corePersonName(item) === corePersonName(trimmed))) return fields as T[];
  const value = writePowerNames([...current, trimmed]);
  const index = fields.findIndex((field) => field.key === slot);
  if (index >= 0) {
    const next = fields.slice();
    next[index] = { ...fields[index]!, value };
    return next;
  }
  return [...fields, { key: slot, value } as T];
}

/** Drop this person from every map slot. Same core name in several roles is all removed. */
export function removePowerName<T extends { key: string; value: string }>(fields: readonly T[], name: string): T[] {
  const key = corePersonName(name);
  if (!key) return fields as T[];
  return fields.map((field) => {
    if (!isPowerMapKey(field.key as ScaFieldKey) || !field.value.trim()) return field;
    const next = writePowerNames(readPowerNames(field.value).filter((item) => corePersonName(item) !== key));
    return next === field.value ? field : { ...field, value: next };
  });
}

export function namesForSlot(
  fields: { key: ScaFieldKey; value: string }[],
  slot: PowerSlotKey,
): string[] {
  const keys: ScaFieldKey[] = [slot, ...(POWER_SLOT_EXTRAS[slot] ?? [])];
  // The AI writes one row per person, so a slot can have several rows.
  return uniquePowerNames(keys.flatMap((key) => fields.filter((field) => field.key === key).flatMap((field) => readPowerNames(field.value))));
}

export function filledPowerSlotCount(fields: { key: ScaFieldKey; value: string }[]): number {
  return POWER_SLOT_KEYS.filter((slot) => namesForSlot(fields, slot).length > 0).length;
}

function powerNameKey(name: string): string {
  return corePersonName(name);
}

/** Everyone on the map once, in slot order, with the first role they appear under. */
export function allPowerNames(fields: { key: ScaFieldKey; value: string }[]): { name: string; slot: PowerSlotKey }[] {
  const people: { name: string; slot: PowerSlotKey }[] = [];
  for (const slot of POWER_SLOT_KEYS) {
    for (const name of namesForSlot(fields, slot)) {
      const key = powerNameKey(name);
      if (!key) continue;
      const at = people.findIndex((person) => powerNameKey(person.name) === key);
      const trimmed = name.trim();
      if (at < 0) people.push({ name: trimmed, slot });
      else if (trimmed.length > people[at]!.name.length) people[at] = { ...people[at]!, name: trimmed };
    }
  }
  return people;
}

/** Unique people on the ring. The same name in several slots counts once. */
const PEOPLE_FIELD_KEYS = new Set<string>([...POWER_SLOT_KEYS, "mentioned", "above"]);

/** Rewrite extracted names to the stored Smart Contact name when there is one match. */
export function linkDraftToKnownPeople<T extends { key: string; value: string }>(fields: T[], dossiers: ScaDossier[]): T[] {
  if (!dossiers.length) return fields;
  return fields.map((field) => {
    if (!PEOPLE_FIELD_KEYS.has(field.key) || !field.value.trim()) return field;
    const next = writePowerNames(
      readPowerNames(field.value).map((name) => {
        const hit = matchKnownPerson(dossiers, name);
        return hit ? mapNameOf(hit) : name;
      }),
    );
    return next === field.value ? field : { ...field, value: next };
  });
}

export function uniquePowerNameCount(nameLists: string[][]): number {
  const seen = new Set<string>();
  for (const names of nameLists) {
    for (const name of names) {
      const key = powerNameKey(name);
      if (key) seen.add(key);
    }
  }
  return seen.size;
}
