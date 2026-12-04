import type { ScaSavedField } from "../types.ts";
import { editMentionedAt, mentionedRows } from "./inlineEdit.ts";
import { SCA_NETWORK_INFO_MAX, SCA_NETWORK_NOTE_MAX, SCA_NETWORK_PHONE_MAX, isEmptyNetworkNote, type ScaNetworkNoteInput } from "./networkNotes.ts";
import { corePersonName } from "./person.ts";
import { POWER_SLOT_KEYS, addNameToPowerSlot, namesForSlot, removePowerName } from "./powerMap.ts";

export type NetworkMergeTarget =
  | { kind: "network"; name: string }
  | { kind: "mentioned"; index: number; value: string; name: string };

function sameTarget(keep: NetworkMergeTarget, drop: NetworkMergeTarget): boolean {
  if (keep.kind === "network" && drop.kind === "network") return corePersonName(keep.name) === corePersonName(drop.name);
  return keep.kind === "mentioned" && drop.kind === "mentioned" && keep.index === drop.index && keep.value === drop.value;
}

function dropMentioned(fields: ScaSavedField[], drop: Extract<NetworkMergeTarget, { kind: "mentioned" }>): ScaSavedField[] {
  const rows = mentionedRows(fields).filter((row) => row.index !== null && row.value === drop.value);
  const row = rows.find((item) => item.index === drop.index) ?? rows[0];
  return row ? editMentionedAt(fields, row, "") : fields;
}

/** A role that lost its only person must not stay as a blank row: saving rejects blank values. */
const filled = (fields: ScaSavedField[]) => fields.filter((field) => field.value.trim());

/** Keep one person on the map / mentioned list; the other is removed. Network roles of the dropped person move onto the kept one. */
export function mergeNetworkPeople(fields: ScaSavedField[], keep: NetworkMergeTarget, drop: NetworkMergeTarget): ScaSavedField[] {
  if (sameTarget(keep, drop)) return fields;
  const dropSlots =
    drop.kind === "network"
      ? POWER_SLOT_KEYS.filter((slot) => namesForSlot(fields, slot).some((name) => corePersonName(name) === corePersonName(drop.name)))
      : [];
  let next = drop.kind === "mentioned" ? dropMentioned(fields, drop) : removePowerName(fields, drop.name);
  if (keep.kind === "network") {
    for (const slot of dropSlots) next = addNameToPowerSlot(next, slot, keep.name);
  }
  return filled(next);
}

/** Take one person off the map or the mentioned list. */
export function removeNetworkTarget(fields: ScaSavedField[], target: NetworkMergeTarget): ScaSavedField[] {
  return filled(target.kind === "mentioned" ? dropMentioned(fields, target) : removePowerName(fields, target.name));
}

/** The confirmed "AI gộp & dọn" plan in one go: each group merged into the person kept, then the junk lines removed. */
export function applyNetworkCleanup(
  fields: ScaSavedField[],
  merges: readonly { keep: NetworkMergeTarget; drops: readonly NetworkMergeTarget[] }[],
  junk: readonly NetworkMergeTarget[],
): ScaSavedField[] {
  let next = fields;
  for (const group of merges) for (const drop of group.drops) next = mergeNetworkPeople(next, group.keep, drop);
  for (const target of junk) next = removeNetworkTarget(next, target);
  return next;
}

function joinText(left: string, right: string, max: number): string {
  const a = left.trim();
  const b = right.trim();
  if (!b || a === b) return a.slice(0, max);
  if (!a) return b.slice(0, max);
  return `${a}\n${b}`.slice(0, max);
}

const emptyNote = { highlight: "", resources: "", note: "", company: "", title: "", sector: "", phone: "" };

/** Notes of the dropped person (and an extra sentence) land on the kept name; the dropped note row is cleared. */
export function mergeNetworkNotes(
  keepName: string,
  keep: Partial<ScaNetworkNoteInput> | undefined,
  drop: Partial<ScaNetworkNoteInput> | undefined,
  extraNote = "",
): { keep: ScaNetworkNoteInput; drop?: ScaNetworkNoteInput } | null {
  const dropEmpty = !drop || isEmptyNetworkNote({ ...emptyNote, ...drop });
  if (dropEmpty && !extraNote.trim()) return null;
  return {
    keep: {
      personName: keepName,
      highlight: joinText(keep?.highlight ?? "", drop?.highlight ?? "", SCA_NETWORK_NOTE_MAX),
      resources: joinText(keep?.resources ?? "", drop?.resources ?? "", SCA_NETWORK_NOTE_MAX),
      note: joinText(keep?.note ?? "", joinText(drop?.note ?? "", extraNote, SCA_NETWORK_NOTE_MAX), SCA_NETWORK_NOTE_MAX),
      company: (keep?.company || drop?.company || "").slice(0, SCA_NETWORK_INFO_MAX),
      title: (keep?.title || drop?.title || "").slice(0, SCA_NETWORK_INFO_MAX),
      sector: (keep?.sector || drop?.sector || "").slice(0, SCA_NETWORK_INFO_MAX),
      phone: (keep?.phone || drop?.phone || "").slice(0, SCA_NETWORK_PHONE_MAX),
    },
    drop:
      drop && corePersonName(drop.personName ?? "") && corePersonName(drop.personName ?? "") !== corePersonName(keepName)
        ? { personName: drop.personName!, ...emptyNote }
        : undefined,
  };
}
