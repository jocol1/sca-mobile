import { SCA_FIELD_INPUT } from "../fieldInput.ts";
import type { ScaDossier, ScaFieldKey } from "../types.ts";
import { dossierHeadline } from "./person.ts";

/** Unique IDs — same name/phone is a duplicate, not a common point. */
const SKIP = new Set<ScaFieldKey>(["alias", "full_name", "phone"]);
const NAME_LIST = new Set<ScaFieldKey>([
  "mentioned",
  "approver",
  "respected",
  "advisor",
  "aligned",
  "introducer",
  "rival",
  "trusted",
  "influences",
  "interaction",
]);

export type CommonPerson = { id: string; name: string };
export type CommonFact = { value: string; fields: ScaFieldKey[]; who: string[] };
export type CommonNoteHit = { id: string; title: string; snippet: string; who: string[] };

export type CommonGround = {
  people: CommonPerson[];
  facts: CommonFact[];
  notes: CommonNoteHit[];
};

function fold(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, " ");
}

function pieces(key: ScaFieldKey, value: string): string[] {
  const split = SCA_FIELD_INPUT[key]?.variant === "area" || NAME_LIST.has(key);
  const raw = split ? value.split(/[\n;•]/) : [value];
  return raw.map((part) => part.trim()).filter((part) => part.length >= 3);
}

function sourcePieces(sourceText: string): string[] {
  return sourceText
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line.length >= 3 && !line.startsWith("source:"));
}

function snippetOf(title: string, content: string): string {
  const text = [title.trim(), content.trim()].filter(Boolean).join(" — ");
  return text.length > 160 ? `${text.slice(0, 159)}…` : text;
}

type Bucket = { value: string; fields: Set<ScaFieldKey>; who: string[] };

function add(seen: Map<string, Bucket>, value: string, who: string, field?: ScaFieldKey) {
  const key = fold(value);
  if (key.length < 3) return;
  const row = seen.get(key);
  if (row) {
    if (field) row.fields.add(field);
    if (!row.who.includes(who)) row.who.push(who);
    return;
  }
  seen.set(key, { value, fields: new Set(field ? [field] : []), who: [who] });
}

function dossierText(dossier: ScaDossier): string {
  return fold(
    [dossier.sourceText, ...dossier.fields.filter((field) => !SKIP.has(field.key)).map((field) => field.value)].join("\n"),
  );
}

/** A short fact on one person also counts when it appears inside another person's longer text. */
function spreadIntoLongerText(seen: Map<string, Bucket>, dossiers: ScaDossier[], people: CommonPerson[]) {
  const texts = new Map(dossiers.map((dossier) => [dossier.id, dossierText(dossier)]));
  for (const [key, row] of seen) {
    if (key.length < 3) continue;
    for (const person of people) {
      if (row.who.includes(person.name)) continue;
      const hay = texts.get(person.id) ?? "";
      if (hay.includes(key)) row.who.push(person.name);
    }
  }
}

/** Every saved field (and the original source text) across the dossiers; a point is shared when two people have the same text. */
export function findCommonGround(
  dossiers: ScaDossier[],
  notes: { id: string; title: string; content: string }[] = [],
): CommonGround {
  const people = dossiers.map((dossier) => ({ id: dossier.id, name: dossierHeadline(dossier) || dossier.displayName }));
  const seen = new Map<string, Bucket>();
  for (const dossier of dossiers) {
    const name = people.find((person) => person.id === dossier.id)?.name ?? dossier.displayName;
    for (const field of dossier.fields) {
      if (SKIP.has(field.key) || !field.value.trim()) continue;
      for (const part of pieces(field.key, field.value)) add(seen, part, name, field.key);
    }
    for (const part of sourcePieces(dossier.sourceText ?? "")) add(seen, part, name);
  }
  spreadIntoLongerText(seen, dossiers, people);
  const facts = [...seen.values()]
    .filter((row) => row.who.length >= 2)
    .map((row) => ({ value: row.value, fields: [...row.fields], who: row.who }));

  const names = people.map((person) => person.name).filter((name) => name.length >= 3);
  const noteHits: CommonNoteHit[] = [];
  for (const note of notes) {
    const hay = fold(`${note.title}\n${note.content}`);
    const who = names.filter((name) => hay.includes(fold(name)));
    if (who.length < 2) continue;
    noteHits.push({ id: note.id, title: note.title.trim() || "Không tiêu đề", snippet: snippetOf(note.title, note.content), who });
  }

  return { people, facts, notes: noteHits };
}

const NOTE_LIMIT = 40;

/** Sort by how many people share it. `limit` is only for tests; the live scan returns every cluster. */
export function pickStrongest(found: CommonGround, limit?: number): CommonGround {
  const facts = [...found.facts].sort(
    (left, right) => right.who.length - left.who.length || left.value.localeCompare(right.value, "vi"),
  );
  const kept = limit != null ? facts.slice(0, limit) : facts;
  const notes = [...found.notes].sort((left, right) => right.who.length - left.who.length).slice(0, NOTE_LIMIT);
  const named = new Set([...kept.flatMap((row) => row.who), ...notes.flatMap((row) => row.who)]);
  return { people: found.people.filter((person) => named.has(person.name)), facts: kept, notes };
}
