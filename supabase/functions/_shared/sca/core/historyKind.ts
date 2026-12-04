import { scaTodayDate } from "./prompt.ts";

export const SCA_HISTORY_KINDS = ["meet", "call", "message", "email", "other"] as const;
export type ScaHistoryKind = (typeof SCA_HISTORY_KINDS)[number];

const KIND_SET = new Set<string>(SCA_HISTORY_KINDS);

/** Guess the type of an older history row that only had a date and a note. */
export function inferHistoryKind(note: string): ScaHistoryKind {
  const text = note.toLowerCase();
  if (/(email|e-mail|\bthư\b)/.test(text)) return "email";
  if (/(gọi|cuộc gọi|điện thoại|\bcall\b)/.test(text)) return "call";
  if (/(zalo|tin nhắn|nhắn|\bchat\b|\bsms\b)/.test(text)) return "message";
  if (/(gặp|họp|meeting)/.test(text)) return "meet";
  return "other";
}

export function isHistoryKind(raw: string): raw is ScaHistoryKind {
  return KIND_SET.has(raw);
}

export type ScaHistoryEntry = {
  when: string;
  kind: ScaHistoryKind;
  title: string;
  body: string;
};

/**
 * Stored as:
 *   Ngày: 20/10/2026
 *   Loại: meet
 *   Title
 *   Body
 * Older rows have no Loại line; the whole note is the body.
 */
export function readHistoryRecord(value: string): ScaHistoryEntry {
  if (!value.startsWith("Ngày: ")) {
    const kind = inferHistoryKind(value);
    const [title, ...rest] = value.split("\n");
    return { when: "", kind, title: (title ?? "").trim(), body: rest.join("\n").trim() };
  }
  const breakAt = value.indexOf("\n");
  if (breakAt === -1) return { when: value.slice("Ngày: ".length).trim(), kind: "other", title: "", body: "" };
  const when = value.slice("Ngày: ".length, breakAt).trim();
  const rest = value.slice(breakAt + 1);
  const typeLine = rest.match(/^Loại:\s*(\w+)\n?/);
  if (typeLine && isHistoryKind(typeLine[1]!)) {
    const note = rest.slice(typeLine[0].length);
    const [title, ...body] = note.split("\n");
    return { when, kind: typeLine[1], title: (title ?? "").trim(), body: body.join("\n").trim() };
  }
  const [title, ...body] = rest.split("\n");
  const titleText = (title ?? "").trim();
  const bodyText = body.join("\n").trim();
  return { when, kind: inferHistoryKind(`${titleText}\n${bodyText}`), title: titleText, body: bodyText };
}

export function writeHistoryRecord(entry: ScaHistoryEntry): string {
  const when = entry.when.trim().slice(0, 40);
  const title = entry.title.trim();
  const body = entry.body.trim();
  const note = [title, body].filter(Boolean).join("\n");
  const dated = when ? `Ngày: ${when}` : "";
  const typed = `Loại: ${entry.kind}`;
  return [dated, typed, note].filter(Boolean).join("\n").slice(0, 500);
}

const WEEKDAYS = ["Chủ Nhật", "Thứ Hai", "Thứ Ba", "Thứ Tư", "Thứ Năm", "Thứ Sáu", "Thứ Bảy"];

/** `20/10/2026` → weekday in Vietnamese, or empty when the date is not that shape. */
export function weekdayOf(when: string): string {
  const match = when.trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (!match) return "";
  const day = Number(match[1]);
  const month = Number(match[2]);
  const year = Number(match[3]);
  const date = new Date(year, month - 1, day);
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) return "";
  return WEEKDAYS[date.getDay()] ?? "";
}

export function viDateToIso(when: string): string {
  const match = when.trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (!match) return "";
  return `${match[3]}-${match[2]!.padStart(2, "0")}-${match[1]!.padStart(2, "0")}`;
}

/** Past dd/mm/yyyy → the next same day (Women's Day 08/03 last year → 08/03 next year). Empty stays empty. */
export function futureViDate(when: string, now = new Date()): string {
  const parsed = parseLooseViDate(when, now);
  if (!parsed) return when.trim();
  const todayIso = viDateToIso(scaTodayDate(now));
  if (!todayIso) return parsed;
  const match = parsed.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (!match) return parsed;
  let year = Number(match[3]);
  for (let i = 0; i < 4; i++) {
    const candidate = `${match[1]}/${match[2]}/${year}`;
    const iso = viDateToIso(candidate);
    if (iso && iso >= todayIso) return candidate;
    year += 1;
  }
  return parsed;
}

/** Fixed-calendar occasions in Vietnam (lunar Tết is skipped). Any of these counts as "nhân dịp". */
const PLAN_OCCASIONS: { md: string; test: RegExp }[] = [
  { md: "01/01", test: /t[eế]t d[uư][owơ]ng|n[aă]m m[oớ]i/i },
  { md: "14/02", test: /valentine|t[iì]nh nh[aâ]n/i },
  { md: "08/03", test: /\b0?8\s*[/.]\s*0?3\b|qu[oôố]c t[eế] ph[uụ] n[uữ]|ph[uụ] n[uữ] qu[oôố]c t[eế]/i },
  { md: "30/04", test: /\b30\s*[/.]\s*0?4\b|gi[aả]i ph[oó]ng/i },
  { md: "01/05", test: /\b0?1\s*[/.]\s*0?5\b|qu[oôố]c t[eế] lao [dđ][oộ]ng/i },
  { md: "01/06", test: /\b0?1\s*[/.]\s*0?6\b|thi[eế]u nhi/i },
  { md: "27/07", test: /\b27\s*[/.]\s*0?7\b|th[uư][owơ]ng binh/i },
  { md: "02/09", test: /\b0?2\s*[/.]\s*0?9\b|qu[oôố]c kh[aá]nh/i },
  { md: "20/10", test: /\b20\s*[/.]\s*10\b|ph[uụ] n[uữ] vi[eệ]t/i },
  { md: "20/11", test: /\b20\s*[/.]\s*11\b|nh[aà] gi[aá]o/i },
  { md: "25/12", test: /\bnoel\b|gi[aá]ng sinh|christmas|\b25\s*[/.]\s*12\b/i },
];

function mdOf(when: string, now: Date): string {
  const parsed = parseLooseViDate(when, now);
  const match = parsed.match(/^(\d{2})\/(\d{2})\//);
  return match ? `${match[1]}/${match[2]}` : "";
}

function nextMd(md: string, now: Date): string {
  const year = Number(scaTodayDate(now).slice(6));
  return year ? futureViDate(`${md}/${year}`, now) : "";
}

function soonestDate(dates: string[], now: Date): string {
  const todayIso = viDateToIso(scaTodayDate(now));
  let best = "";
  let bestIso = "";
  for (const date of dates) {
    const iso = viDateToIso(date);
    if (!iso || iso < todayIso) continue;
    if (!bestIso || iso < bestIso) {
      best = date;
      bestIso = iso;
    }
  }
  return best;
}

function soonestOccasion(now: Date): string {
  return soonestDate(PLAN_OCCASIONS.map((item) => nextMd(item.md, now)), now);
}

/**
 * Date for a plan step: keep a future day; a past day becomes the next time that occasion comes
 * (8/3, 20/10, 20/11, Noel, birthday… — not only birthday). "Nhân dịp lễ" with no day → the next occasion.
 */
export function nextOccasionDate(title: string, date = "", now = new Date(), birthDate = ""): string {
  const todayIso = viDateToIso(scaTodayDate(now));
  const given = parseLooseViDate(date, now);
  if (given && viDateToIso(given) >= todayIso) return given;

  const found: string[] = [];
  if (/sinh nh[aậ]t|birthday/i.test(title) && birthDate.trim()) {
    const md = mdOf(birthDate, now);
    if (md) found.push(nextMd(md, now));
  }
  const hay = `${title} ${date}`;
  for (const occ of PLAN_OCCASIONS) {
    if (occ.test.test(hay)) found.push(nextMd(occ.md, now));
  }
  const inTitle = title.match(/\b(\d{1,2})[/.](\d{1,2})\b/);
  if (inTitle) found.push(nextMd(`${String(Number(inTitle[1])).padStart(2, "0")}/${String(Number(inTitle[2])).padStart(2, "0")}`, now));
  if (found.length === 0) {
    if (given || /nh[aâ]n d[iị]p|\bl[eễ]\b|k[ỷy] ni[eệ]m/i.test(title)) found.push(soonestOccasion(now));
  }

  return soonestDate(found, now);
}

export function isoToViDate(iso: string): string {
  const match = iso.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return "";
  return `${match[3]}/${match[2]}/${match[1]}`;
}

function padDatePart(value: number): string {
  return String(value).padStart(2, "0");
}

function viDateFromParts(day: number, month: number, year: number): string {
  if (month < 1 || month > 12 || day < 1 || day > 31) return "";
  const date = new Date(year, month - 1, day);
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) return "";
  return `${padDatePart(day)}/${padDatePart(month)}/${year}`;
}

/** `20/10/2026`, `20/10`, `20 tháng 10` → `20/10/2026`. Empty when nothing looks like a date. */
export function parseLooseViDate(text: string, now = new Date()): string {
  const year = now.getFullYear();
  const plain = text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
  const word = plain.match(/\b(\d{1,2})\s*thang\s*(\d{1,2})(?:\s*(\d{4}))?\b/);
  const slash = text.match(/\b(\d{1,2})[/.](\d{1,2})(?:[/.](\d{2,4}))?\b/);
  const hit = word ?? slash;
  if (!hit) return "";
  const day = Number(hit[1]);
  const month = Number(hit[2]);
  let y = hit[3] ? Number(hit[3]) : year;
  if (y < 100) y += 2000;
  return viDateFromParts(day, month, y);
}

export function historySortKey(when: string): number {
  const match = when.trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (!match) return 0;
  return Date.UTC(Number(match[3]), Number(match[2]) - 1, Number(match[1]));
}

/** Oldest dated meet (or any dated row) — the "Quen qua" line on the profile header. */
export function earliestMeet(values: string[]): { title: string; when: string } | null {
  const rows = values.map(readHistoryRecord).filter((row) => row.title || row.when || row.body);
  if (!rows.length) return null;
  const meets = rows.filter((row) => row.kind === "meet");
  const pool = meets.length ? meets : rows;
  pool.sort((left, right) => {
    const a = historySortKey(left.when);
    const b = historySortKey(right.when);
    if (a && b) return a - b;
    if (a) return -1;
    if (b) return 1;
    return 0;
  });
  const first = pool[0]!;
  return { title: first.title || first.body.split("\n")[0] || "", when: first.when };
}
