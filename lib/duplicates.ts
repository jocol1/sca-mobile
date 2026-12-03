import { dossierHeadline, dossierMeta } from "./person";
import type { ScaDossier } from "./types";

export type DupReason = "phone" | "email" | "name";

export type DupPair = {
  id: string;
  a: ScaDossier;
  b: ScaDossier;
  reasons: DupReason[];
};

function normPhone(value: string): string {
  return value.replace(/\D/g, "");
}

function normEmail(value: string): string {
  return value.trim().toLowerCase();
}

function normName(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, " ");
}

function emailOf(d: ScaDossier): string {
  return normEmail(d.fields.find((f) => f.key === "email")?.value || "");
}

/** Cặp nghi trùng trong danh sách (ưu tiên phone/email, rồi trùng tên). */
export function findDuplicatePairs(rows: ScaDossier[]): DupPair[] {
  const pairs: DupPair[] = [];
  const seen = new Set<string>();

  for (let i = 0; i < rows.length; i++) {
    for (let j = i + 1; j < rows.length; j++) {
      const a = rows[i];
      const b = rows[j];
      const reasons: DupReason[] = [];
      const pa = normPhone(dossierMeta(a).phone);
      const pb = normPhone(dossierMeta(b).phone);
      if (pa.length >= 8 && pa === pb) reasons.push("phone");
      const ea = emailOf(a);
      const eb = emailOf(b);
      if (ea && ea === eb) reasons.push("email");
      const na = normName(dossierHeadline(a));
      const nb = normName(dossierHeadline(b));
      if (na && na === nb) reasons.push("name");
      if (!reasons.length) continue;
      // Name-only only if no stronger signal elsewhere? Keep name as soft dup.
      const key = [a.id, b.id].sort().join(":");
      if (seen.has(key)) continue;
      seen.add(key);
      pairs.push({ id: key, a, b, reasons });
    }
  }

  return pairs.sort((left, right) => {
    const score = (r: DupReason[]) => (r.includes("phone") ? 4 : 0) + (r.includes("email") ? 2 : 0) + (r.includes("name") ? 1 : 0);
    return score(right.reasons) - score(left.reasons);
  });
}

export const DUP_REASON_LABEL: Record<DupReason, string> = {
  phone: "Trùng SĐT",
  email: "Trùng email",
  name: "Trùng tên",
};
