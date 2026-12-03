import { parseNameRole } from "./parse";
import { TAB_KEYS, fieldValue } from "./tabFields";
import type { ScaDossier } from "./types";

export type PowerEdge = {
  roleKey: string;
  label: string;
  name: string;
  roleNote: string;
  /** Khớp hồ sơ Smart khác nếu tìm được theo tên. */
  targetId: string | null;
};

export type PowerNode = {
  id: string;
  name: string;
  company: string;
  edgeCount: number;
};

function normalizeName(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function findDossierByName(people: ScaDossier[], rawName: string): ScaDossier | null {
  const needle = normalizeName(rawName);
  if (!needle) return null;
  return (
    people.find((p) => {
      const names = [p.displayName, fieldValue(p, "full_name"), fieldValue(p, "alias")]
        .map(normalizeName)
        .filter(Boolean);
      return names.some((n) => n === needle || n.includes(needle) || needle.includes(n));
    }) ?? null
  );
}

export function edgesForPerson(center: ScaDossier, people: ScaDossier[]): PowerEdge[] {
  return TAB_KEYS.relations
    .map((roleKey) => {
      const raw = fieldValue(center, roleKey);
      if (!raw) return null;
      const parsed = parseNameRole(raw);
      const name = parsed.name || raw;
      const hit = findDossierByName(
        people.filter((p) => p.id !== center.id),
        name,
      );
      return {
        roleKey,
        label: roleKey,
        name,
        roleNote: parsed.role || "",
        targetId: hit?.id ?? null,
      } satisfies PowerEdge;
    })
    .filter(Boolean) as PowerEdge[];
}

export function powerNodes(people: ScaDossier[]): PowerNode[] {
  return people
    .map((p) => ({
      id: p.id,
      name: p.displayName,
      company: fieldValue(p, "company"),
      edgeCount: TAB_KEYS.relations.filter((k) => fieldValue(p, k)).length,
    }))
    .sort((a, b) => b.edgeCount - a.edgeCount || a.name.localeCompare(b.name, "vi"));
}
