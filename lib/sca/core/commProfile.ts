/**
 * "Phong cách giao tiếp" as DISC + VAKAD scores (0–100), shown like the HR profile cards.
 * Stored in the one text field so AI, search and old dossiers keep working:
 *   DISC: D 70 · I 30 · C 60 · S 20
 *   VAKAD: V 60 · A 40 · K 20 · AD 80
 *   (anything else = free note)
 */
export const DISC_CODES = ["D", "I", "C", "S"] as const;
export const VAKAD_CODES = ["V", "A", "K", "AD"] as const;
export type DiscCode = (typeof DISC_CODES)[number];
export type VakadCode = (typeof VAKAD_CODES)[number];

export type CommProfile = {
  disc: Partial<Record<DiscCode, number>>;
  vakad: Partial<Record<VakadCode, number>>;
  note: string;
};

const DISC_LINE = /^\s*disc\s*[:\-]\s*(.*)$/i;
const VAKAD_LINE = /^\s*vakad\s*[:\-]\s*(.*)$/i;

function clampScore(raw: string): number {
  const value = Number(raw);
  return Number.isFinite(value) ? Math.max(0, Math.min(100, Math.round(value))) : 0;
}

function readScores<T extends string>(text: string, codes: readonly T[]): Partial<Record<T, number>> {
  const out: Partial<Record<T, number>> = {};
  // Longest codes first, so "AD 80" is not read as "A".
  const alternatives = [...codes].sort((left, right) => right.length - left.length).join("|");
  const pair = new RegExp(`(?:^|[^A-Za-z])(${alternatives})\\s*[:=]?\\s*(\\d{1,3})`, "gi");
  for (const match of text.matchAll(pair)) {
    const code = codes.find((item) => item.toLowerCase() === match[1].toLowerCase());
    if (code && out[code] === undefined) out[code] = clampScore(match[2]);
  }
  return out;
}

export function parseCommProfile(value: string): CommProfile {
  const profile: CommProfile = { disc: {}, vakad: {}, note: "" };
  const notes: string[] = [];
  for (const line of value.split(/\n/)) {
    const disc = DISC_LINE.exec(line);
    const vakad = VAKAD_LINE.exec(line);
    if (disc) profile.disc = { ...profile.disc, ...readScores(disc[1], DISC_CODES) };
    else if (vakad) profile.vakad = { ...profile.vakad, ...readScores(vakad[1], VAKAD_CODES) };
    else notes.push(line);
  }
  // Only leading blank lines go: a space or newline being typed at the end must survive a round trip.
  while (notes.length > 0 && !notes[0].trim()) notes.shift();
  profile.note = notes.join("\n");
  return profile;
}

function scoreLine<T extends string>(label: string, codes: readonly T[], scores: Partial<Record<T, number>>): string | null {
  const parts = codes.filter((code) => typeof scores[code] === "number").map((code) => `${code} ${scores[code]}`);
  return parts.length ? `${label}: ${parts.join(" · ")}` : null;
}

export function formatCommProfile(profile: CommProfile, max = 500): string {
  return [scoreLine("DISC", DISC_CODES, profile.disc), scoreLine("VAKAD", VAKAD_CODES, profile.vakad), profile.note.trim() ? profile.note : null]
    .filter(Boolean)
    .join("\n")
    .slice(0, max);
}

export function hasCommScores(profile: CommProfile): boolean {
  return Object.keys(profile.disc).length > 0 || Object.keys(profile.vakad).length > 0;
}

/** The strongest DISC and VAKAD codes, e.g. "D · AD", for a one-line summary. */
export function commHeadline(profile: CommProfile): string {
  const top = <T extends string>(scores: Partial<Record<T, number>>): T | null => {
    const entries = Object.entries(scores) as [T, number][];
    if (entries.length === 0) return null;
    return entries.reduce((best, entry) => (entry[1] > best[1] ? entry : best))[0];
  };
  return [top(profile.disc), top(profile.vakad)].filter(Boolean).join(" · ");
}
