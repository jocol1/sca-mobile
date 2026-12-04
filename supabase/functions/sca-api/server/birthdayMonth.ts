const YEAR_ONLY_RE = /^\d{4}-01-01$/;

/** `MM-DD` from an ISO birthday, or null when missing / year-only. */
export function birthdayMonthDay(value: string | null | undefined): string | null {
  if (!value) return null;
  const iso = value.slice(0, 10);
  if (iso.length < 10 || YEAR_ONLY_RE.test(iso)) return null;
  return iso.slice(5, 10);
}

export function isUpcomingBirthdayThisMonth(
  birthday: string | null | undefined,
  now = new Date(),
): boolean {
  const md = birthdayMonthDay(birthday);
  if (!md) return false;
  const mm = String(now.getMonth() + 1).padStart(2, "0");
  const dd = String(now.getDate()).padStart(2, "0");
  return md.slice(0, 2) === mm && md >= `${mm}-${dd}`;
}

export function isBirthdayToday(birthday: string | null | undefined, now = new Date()): boolean {
  const md = birthdayMonthDay(birthday);
  if (!md) return false;
  const mm = String(now.getMonth() + 1).padStart(2, "0");
  const dd = String(now.getDate()).padStart(2, "0");
  return md === `${mm}-${dd}`;
}

export function formatMonthDay(iso: string | null | undefined): string {
  const md = birthdayMonthDay(iso) ?? iso?.slice(5, 10);
  if (!md || md.length < 5) return "";
  return `${md.slice(3, 5)}/${md.slice(0, 2)}`;
}
