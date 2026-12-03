import { parseDated } from "./parse";

export type Ymd = { y: number; m: number; d: number };

export type ReminderDraft = {
  id: string;
  title: string;
  body: string;
  at: Date;
};

const HOUR = 8;

export function parseViDate(raw: string): Ymd | null {
  const full = /^(\d{1,2})[/.\\-](\d{1,2})[/.\\-](\d{4})$/.exec(raw.trim());
  if (!full) return null;
  const d = Number(full[1]);
  const m = Number(full[2]);
  const y = Number(full[3]);
  if (m < 1 || m > 12 || d < 1 || d > 31) return null;
  return { y, m, d };
}

export function nextBirthday(birth: Ymd, now: Date): Date {
  const at = (year: number) => new Date(year, birth.m - 1, birth.d, HOUR, 0, 0, 0);
  const thisYear = at(now.getFullYear());
  return thisYear.getTime() > now.getTime() ? thisYear : at(now.getFullYear() + 1);
}

export function reminderDrafts(
  dossiers: { id: string; displayName: string; fields: { key: string; value: string }[] }[],
  now = new Date(),
): ReminderDraft[] {
  const out: ReminderDraft[] = [];
  for (const row of dossiers) {
    const name =
      row.fields.find((field) => field.key === "full_name" || field.key === "alias")?.value.trim() || row.displayName;
    const birthRaw = row.fields.find((field) => field.key === "birth_date")?.value ?? "";
    const birth = parseViDate(birthRaw);
    if (birth) {
      out.push({
        id: `sca-bday-${row.id}`,
        title: `Sinh nhật ${name}`,
        body: `${name} — hôm nay`,
        at: nextBirthday(birth, now),
      });
    }
    for (const field of row.fields) {
      if (field.key !== "upcoming" && field.key !== "interaction") continue;
      const dated = parseDated(field.value);
      const when = parseViDate(dated.when);
      if (!when) continue;
      const day = new Date(when.y, when.m - 1, when.d, HOUR, 0, 0, 0);
      if (day.getTime() <= now.getTime()) continue;
      const body = dated.body || name;
      const stamp = `${when.y}${String(when.m).padStart(2, "0")}${String(when.d).padStart(2, "0")}`;
      out.push({ id: `sca-day-${row.id}-${stamp}`, title: name, body, at: day });
      const eve = new Date(day.getTime() - 24 * 60 * 60 * 1000);
      if (eve.getTime() > now.getTime()) {
        out.push({ id: `sca-eve-${row.id}-${stamp}`, title: `Ngày mai: ${name}`, body, at: eve });
      }
    }
  }
  return out;
}
