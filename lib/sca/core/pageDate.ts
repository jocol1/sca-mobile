/**
 * The date an article was published, read from the page's own markup: the meta tags news sites fill in
 * (article:published_time, datePublished …), the JSON-LD block, or the first <time datetime>. Returns YYYY-MM-DD, or
 * null when the page says nothing usable.
 */
const META_NAMES = [
  "article:published_time",
  "og:article:published_time",
  "og:published_time",
  "datepublished",
  "pubdate",
  "publishdate",
  "publish-date",
  "publish_date",
  "date",
  "dc.date.issued",
  "dc.date",
  "sailthru.date",
  "parsely-pub-date",
];

/** "2026-05-05T10:00:00+07:00", "2026-05-05", "2026/05/05" or "05/05/2026" → "2026-05-05"; anything else → null. */
export function normalizePageDate(raw: string, now = new Date()): string | null {
  const text = raw.trim();
  let year = "";
  let month = "";
  let day = "";
  let match = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/.exec(text);
  if (match) [, year, month, day] = match as unknown as string[];
  else if ((match = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})/.exec(text))) [, day, month, year] = match as unknown as string[];
  if (!year) return null;
  const y = Number(year);
  const m = Number(month);
  const d = Number(day);
  if (y < 1990 || y > now.getFullYear() + 1 || m < 1 || m > 12 || d < 1 || d > 31) return null;
  return `${year}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

function attr(tag: string, name: string): string {
  const match = new RegExp(`${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, "i").exec(tag);
  return (match?.[1] ?? match?.[2] ?? "").trim();
}

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };

function decodeEntities(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (whole, code: string) => {
    if (code[0] === "#") {
      const n = code[1]?.toLowerCase() === "x" ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10);
      return Number.isFinite(n) && n > 0 && n < 0x110000 ? String.fromCodePoint(n) : whole;
    }
    return ENTITIES[code.toLowerCase()] ?? whole;
  });
}

/** The article's title: og:title / twitter:title (what the site shares), else the page <title>. Null when there is none. */
export function pageTitleFromHtml(html: string): string | null {
  const head = html.slice(0, 400_000);
  const clean = (raw: string) => decodeEntities(raw).replace(/\s+/g, " ").trim().slice(0, 200);
  for (const name of ["og:title", "twitter:title"]) {
    for (const tag of head.match(/<meta\b[^>]*>/gi) ?? []) {
      if ((attr(tag, "property") || attr(tag, "name")).toLowerCase() !== name) continue;
      const title = clean(attr(tag, "content"));
      if (title) return title;
    }
  }
  const title = clean(/<title\b[^>]*>([\s\S]*?)<\/title>/i.exec(head)?.[1] ?? "");
  return title || null;
}

export function pageDateFromHtml(html: string, now = new Date()): string | null {
  const head = html.slice(0, 400_000);
  // 1. <meta property|name|itemprop="…published…" content="…">
  const wanted = new Set(META_NAMES);
  for (const tag of head.match(/<meta\b[^>]*>/gi) ?? []) {
    const key = (attr(tag, "property") || attr(tag, "name") || attr(tag, "itemprop")).toLowerCase();
    if (!wanted.has(key)) continue;
    const date = normalizePageDate(attr(tag, "content"), now);
    if (date) return date;
  }
  // 1b. any meta whose name mentions "publish" (sites invent their own: "article:publish_date", "publish_time"…)
  for (const tag of head.match(/<meta\b[^>]*>/gi) ?? []) {
    const key = (attr(tag, "property") || attr(tag, "name") || attr(tag, "itemprop")).toLowerCase();
    if (!/publish|pubdate|created/.test(key)) continue;
    const date = normalizePageDate(attr(tag, "content"), now);
    if (date) return date;
  }
  // 2. JSON in the page (JSON-LD or the site's own data): "datePublished", "publishDate", "published_at"…
  for (const match of head.matchAll(/"(?:datePublished|publishDate|publishedDate|publishedAt|published_at|publish_date|pubDate|dateCreated|createdDate|uploadDate)"\s*:\s*"([^"]+)"/gi)) {
    const date = normalizePageDate(match[1] ?? "", now);
    if (date) return date;
  }
  // 3. any element marked as the publication date: <span itemprop="datePublished" content="…">, data-published="…"
  for (const tag of head.match(/<[a-z][^>]*(?:itemprop\s*=\s*["']datePublished["']|data-(?:published|publish-date|date)\s*=)[^>]*>/gi) ?? []) {
    const date = normalizePageDate(attr(tag, "content") || attr(tag, "datetime") || attr(tag, "data-published") || attr(tag, "data-publish-date") || attr(tag, "data-date"), now);
    if (date) return date;
  }
  // 4. the first <time datetime="…"> (often the byline)
  for (const tag of head.match(/<time\b[^>]*>/gi) ?? []) {
    const date = normalizePageDate(attr(tag, "datetime"), now);
    if (date) return date;
  }
  // 5. last resort: the first full timestamp written on the page ("2026-07-20T08:48:28"). A page that says nothing
  //    else about its date usually prints this one for the article itself.
  //    A stamp from today is the time the page was built, not when the article came out: skipped.
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  for (const match of head.matchAll(/\b(\d{4}-\d{2}-\d{2})T\d{2}:\d{2}/g)) {
    const date = normalizePageDate(match[1]!, now);
    if (date && date < today) return date;
  }
  return null;
}
