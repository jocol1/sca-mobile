const YMD_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const YM_RE = /^(\d{4})-(\d{2})$/;

export function localYmd(d = new Date()): string {
  const date = d instanceof Date && !Number.isNaN(d.getTime()) ? d : new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

export function parseLocalYmd(ymd: string | null | undefined): Date | null {
  const match = YMD_RE.exec((ymd ?? "").trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(year, month - 1, day);
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) return null;
  return date;
}

export function formatDmy(ymd: string): string {
  const match = YMD_RE.exec(ymd);
  if (!match) return ymd;
  return `${match[3]}/${match[2]}/${match[1]}`;
}

export function formatMy(ymdOrYm: string): string {
  const ymd = YMD_RE.exec(ymdOrYm);
  if (ymd) return `${ymd[2]}/${ymd[1]}`;
  const ym = YM_RE.exec(ymdOrYm);
  if (ym) return `${ym[2]}/${ym[1]}`;
  return ymdOrYm;
}

/** Keep the day-of-month when switching YYYY-MM, clamped to that month's last day. */
export function applyMonth(ymd: string, ym: string): string {
  const current = parseLocalYmd(ymd);
  const match = YM_RE.exec(ym);
  if (!current || !match) return ymd;
  const year = Number(match[1]);
  const month = Number(match[2]);
  if (month < 1 || month > 12) return ymd;
  const last = new Date(year, month, 0).getDate();
  return localYmd(new Date(year, month - 1, Math.min(current.getDate(), last)));
}

export function monthEndYmd(d: Date): string {
  return localYmd(new Date(d.getFullYear(), d.getMonth() + 1, 0));
}

export function addCalendarYears(ymd: string, years: number): string {
  const parsed = parseLocalYmd(ymd);
  if (!parsed) return ymd;
  return localYmd(new Date(parsed.getFullYear() + years, parsed.getMonth(), parsed.getDate()));
}

/** Whole years old on `onYmd` (local calendar), or null if the birthday is invalid. */
export function ageYearsOn(birthdayYmd: string, onYmd = localYmd()): number | null {
  const born = parseLocalYmd(birthdayYmd);
  const on = parseLocalYmd(onYmd);
  if (!born || !on) return null;
  let age = on.getFullYear() - born.getFullYear();
  const hadBirthday =
    on.getMonth() > born.getMonth() || (on.getMonth() === born.getMonth() && on.getDate() >= born.getDate());
  if (!hadBirthday) age -= 1;
  if (age < 0 || age > 130) return null;
  return age;
}
