export type CommProfile = {
  disc: Partial<Record<"D" | "I" | "C" | "S", number>>;
  vakad: Partial<Record<"V" | "A" | "K" | "AD", number>>;
  note: string;
};

const DISC_LINE = /^\s*disc\s*[:\-]\s*(.*)$/i;
const VAKAD_LINE = /^\s*vakad\s*[:\-]\s*(.*)$/i;

function scores(text: string, codes: readonly string[]): Partial<Record<string, number>> {
  const out: Partial<Record<string, number>> = {};
  const alt = [...codes].sort((a, b) => b.length - a.length).join("|");
  const pair = new RegExp(`(?:^|[^A-Za-z])(${alt})\\s*[:=]?\\s*(\\d{1,3})`, "gi");
  for (const match of text.matchAll(pair)) {
    const code = codes.find((item) => item.toLowerCase() === match[1].toLowerCase());
    if (code && out[code] === undefined) out[code] = Math.max(0, Math.min(100, Number(match[2]) || 0));
  }
  return out;
}

export function parseCommProfile(value: string): CommProfile {
  const profile: CommProfile = { disc: {}, vakad: {}, note: "" };
  const notes: string[] = [];
  for (const line of value.split(/\n/)) {
    const disc = DISC_LINE.exec(line);
    const vakad = VAKAD_LINE.exec(line);
    if (disc) profile.disc = { ...profile.disc, ...scores(disc[1], ["D", "I", "C", "S"]) };
    else if (vakad) profile.vakad = { ...profile.vakad, ...scores(vakad[1], ["AD", "V", "A", "K"]) };
    else notes.push(line);
  }
  while (notes.length && !notes[0].trim()) notes.shift();
  profile.note = notes.join("\n").trim();
  return profile;
}

export function parseDated(value: string): { when: string; body: string } {
  const match = value.match(/^\s*Ngày:\s*([^\n]+)\n?([\s\S]*)$/i);
  if (!match) return { when: "", body: value.trim() };
  return { when: match[1].trim(), body: match[2].trim() };
}

export function parseNameRole(value: string): { name: string; role: string } {
  const cut = value.split(/\s+[—–-]\s+/);
  if (cut.length < 2) return { name: value.trim(), role: "" };
  return { name: cut[0].trim(), role: cut.slice(1).join(" — ").trim() };
}
