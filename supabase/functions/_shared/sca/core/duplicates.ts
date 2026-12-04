import type { ScaDossier, ScaSavedField } from "../types.ts";
import { dossierMeta } from "./person.ts";

export type ScaDuplicatePair = { a: ScaDossier; b: ScaDossier; reason: string };

const PAIRS_MAX = 10;

const norm = (value: string) => value.normalize("NFC").trim().toLowerCase().replace(/\s+/g, " ");
const digits = (value: string) => value.replace(/\D/g, "");

function namesOf(dossier: ScaDossier): string[] {
  const named = dossier.fields.filter((field) => field.key === "full_name" || field.key === "alias").map((field) => field.value);
  return [...new Set([dossier.displayName, ...named].map(norm).filter(Boolean))];
}

/** Smart people that look like the same person: same name or alias, or the same phone number. */
export function findSmartDuplicatePairs(dossiers: ScaDossier[]): ScaDuplicatePair[] {
  const live = dossiers.filter((dossier) => !dossier.archivedAt);
  const pairs: ScaDuplicatePair[] = [];
  for (let i = 0; i < live.length && pairs.length < PAIRS_MAX; i++) {
    for (let j = i + 1; j < live.length && pairs.length < PAIRS_MAX; j++) {
      const a = live[i]!;
      const b = live[j]!;
      const phoneA = digits(dossierMeta(a).phone);
      const phoneB = digits(dossierMeta(b).phone);
      if (phoneA.length >= 8 && phoneA === phoneB) {
        pairs.push({ a, b, reason: "cùng số điện thoại" });
        continue;
      }
      const namesB = new Set(namesOf(b));
      if (namesOf(a).some((name) => namesB.has(name))) pairs.push({ a, b, reason: "cùng tên" });
    }
  }
  return pairs;
}

/** The kept person's fields win; fields only the other person has are added. */
export function mergeSmartFields(keep: ScaSavedField[], drop: ScaSavedField[]): ScaSavedField[] {
  const have = new Set(keep.filter((field) => field.value.trim()).map((field) => field.key));
  const next = keep.filter((field) => field.value.trim());
  for (const field of drop) {
    if (field.value.trim() && !have.has(field.key)) next.push(field);
  }
  return next;
}
