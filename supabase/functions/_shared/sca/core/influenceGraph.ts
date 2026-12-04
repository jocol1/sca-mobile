import { matchKnownPerson } from "./person.ts";
import { namesForSlot, type PowerSlotKey } from "./powerMap.ts";
import type { ScaDossier } from "../types.ts";

/**
 * Roles where the named person acts on the dossier's owner (they decide for, sway, or are trusted by
 * them). "influences" runs the other way: the dossier's person acts on the named one. Shared interest
 * and conflict are ties, not influence, and are not counted.
 */
const ACTS_ON_OWNER: PowerSlotKey[] = ["approver", "advisor", "respected", "trusted", "introducer"];

export type InfluenceRank = {
  /** Display name as first written. */
  name: string;
  /** The Smart dossier with this name, when there is one. */
  dossierId: string | null;
  /** Distinct Smart people this person acts on. */
  reach: number;
  /** Of those, people they decide for (approver role). */
  decides: number;
};

const norm = (value: string) => value.normalize("NFC").trim().toLowerCase().replace(/\s+/g, " ");

/**
 * Who influences the most people across the user's Smart Contacts, built from every dossier's power
 * map. Names are matched to dossiers the same way the power map does (name or alias).
 */
export function rankInfluence(dossiers: ScaDossier[], limit = 8): InfluenceRank[] {
  const byName = new Map<string, { name: string; dossierId: string | null; reach: Set<string>; decides: Set<string> }>();

  const touch = (name: string) => {
    const key = norm(name);
    if (!key) return null;
    let entry = byName.get(key);
    if (!entry) {
      const dossier = matchKnownPerson(dossiers, name);
      entry = { name: name.trim(), dossierId: dossier?.id ?? null, reach: new Set(), decides: new Set() };
      byName.set(key, entry);
    }
    return entry;
  };

  for (const dossier of dossiers) {
    const owner = norm(dossier.displayName) || dossier.id;
    for (const slot of ACTS_ON_OWNER) {
      for (const name of namesForSlot(dossier.fields, slot)) {
        const entry = touch(name);
        if (!entry || norm(name) === owner) continue;
        entry.reach.add(dossier.id);
        if (slot === "approver") entry.decides.add(dossier.id);
      }
    }
    const self = touch(dossier.displayName);
    if (!self) continue;
    for (const name of namesForSlot(dossier.fields, "influences")) {
      const key = norm(name);
      if (key && key !== owner) self.reach.add(`name:${key}`);
    }
  }

  return [...byName.values()]
    .filter((entry) => entry.reach.size > 0)
    .map((entry) => ({ name: entry.name, dossierId: entry.dossierId, reach: entry.reach.size, decides: entry.decides.size }))
    .sort((a, b) => b.reach - a.reach || b.decides - a.decides || a.name.localeCompare(b.name, "vi"))
    .slice(0, limit);
}

/** How many named people sit in each role of one person's map. */
export function roleCounts(dossier: ScaDossier): Record<PowerSlotKey, number> {
  const slots: PowerSlotKey[] = ["approver", "respected", "advisor", "aligned", "introducer", "rival", "trusted", "influences"];
  return Object.fromEntries(slots.map((slot) => [slot, namesForSlot(dossier.fields, slot).length])) as Record<
    PowerSlotKey,
    number
  >;
}
