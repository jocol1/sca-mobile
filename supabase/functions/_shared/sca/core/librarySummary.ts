import { extractJson } from "./extractJson.ts";
import type { ScaLibraryItem } from "./library.ts";

export const LIBRARY_SUMMARY_MAX = 1200;
export const LIBRARY_SOURCE_MAX = 8000;
export const LIBRARY_PROMPT_MAX = 3000;
/** Room for documents analysed on their own (no dossier beside them). */
export const LIBRARY_DEEP_MAX = 14000;

export const SCA_LIBRARY_SUMMARY_PROMPT = `Tóm tắt tài liệu này cho một hồ sơ Smart Contact. Viết tiếng Việt, 3–6 câu: nội dung chính, người/tổ chức liên quan, điều đáng chú ý với quan hệ. Chỉ dựa vào đoạn dưới. Không bịa. Thiếu dữ liệu thì nói thiếu gì.
JSON duy nhất, không markdown: {"summary":""}`;

export function librarySourceMeta(item: Pick<ScaLibraryItem, "kind" | "title" | "url" | "sourceName" | "fileName" | "note">): string {
  const lines = [`Tiêu đề: ${item.title}`, `Loại: ${item.kind}`];
  if (item.sourceName) lines.push(`Nguồn: ${item.sourceName}`);
  if (item.url) lines.push(`URL: ${item.url}`);
  if (item.fileName) lines.push(`File: ${item.fileName}`);
  if (item.note) lines.push("[ghi chú]", item.note);
  return lines.join("\n");
}

export function htmlToPlain(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#x([0-9a-f]+);/gi, (_, hex: string) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec: string) => String.fromCodePoint(Number(dec)))
    .replace(/\s+/g, " ")
    .trim();
}

export function isPublicHttpUrl(raw: string): boolean {
  let parsed: URL;
  try {
    parsed = new URL(raw);
  } catch {
    return false;
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return false;
  const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (host === "localhost" || host.endsWith(".localhost") || host === "0.0.0.0" || host.includes(":")) {
    return false;
  }
  if (/^(\d{1,3}\.){3}\d{1,3}$/.test(host)) {
    const [a, b] = host.split(".").map(Number);
    if (a === 10 || a === 127 || (a === 192 && b === 168) || (a === 172 && b >= 16 && b <= 31) || (a === 169 && b === 254)) return false;
  }
  return true;
}

export function libraryForPrompt(
  items: Pick<ScaLibraryItem, "id" | "title" | "url" | "sourceName" | "note" | "aiSummary" | "useInAi">[],
  itemIds?: readonly string[],
  /** Documents are the only source (picked and analysed on their own): each gets far more room than beside a dossier. */
  deep = false,
): string {
  const allow = itemIds?.length ? new Set(itemIds) : null;
  const used = (allow ? items.filter((item) => allow.has(item.id)) : items.filter((item) => item.useInAi)).slice(0, 12);
  if (used.length === 0) return "";
  const lines = ["[tài liệu liên quan]"];
  for (const item of used) {
    lines.push(`- ${item.title}${item.sourceName ? ` (${item.sourceName})` : ""}${item.url ? ` ${item.url}` : ""}`);
    // The summary, and the note the user wrote beside it (both are what is known about this document).
    const body = deep ? [item.aiSummary, item.note].map((text) => text.trim()).filter(Boolean).join("\n") : (item.aiSummary || item.note).trim();
    if (body) lines.push(body.slice(0, deep ? 1500 : 500));
  }
  return lines.join("\n").slice(0, deep ? LIBRARY_DEEP_MAX : LIBRARY_PROMPT_MAX);
}

export type LibraryWebHit = { title: string; url: string; snippet: string };
/** A photo Google/Brave returned for this person; `imageUrl` is the file, `url` is the page it came from. */
export function unwrapDuckDuckGoUrl(href: string): string {
  try {
    const parsed = new URL(href, "https://duckduckgo.com");
    const target = parsed.searchParams.get("uddg") || parsed.href;
    return isPublicHttpUrl(target) ? target : "";
  } catch {
    return "";
  }
}

export function parseDuckDuckGoHtml(html: string, max = 8): LibraryWebHit[] {
  const hits: LibraryWebHit[] = [];
  const seen = new Set<string>();
  // Each result: a title link (result__a), then its snippet (result__snippet) before the next title.
  const titles = [...html.matchAll(/<a[^>]*class="[^"]*result__a[^"]*"[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi)];
  const snippets = [...html.matchAll(/<(?:a|div|td)[^>]*class="[^"]*result__snippet[^"]*"[^>]*>([\s\S]*?)<\/(?:a|div|td)>/gi)];
  titles.forEach((match, index) => {
    if (hits.length >= max) return;
    const url = unwrapDuckDuckGoUrl(match[1] ?? "");
    const title = htmlToPlain(match[2] ?? "").slice(0, 160);
    if (!url || !title || seen.has(url)) return;
    seen.add(url);
    const from = match.index ?? 0;
    const to = titles[index + 1]?.index ?? Infinity;
    const snippet = snippets.find((item) => (item.index ?? 0) > from && (item.index ?? 0) < to);
    hits.push({ title, url, snippet: snippet ? htmlToPlain(snippet[1] ?? "").slice(0, 300) : "" });
  });
  return hits;
}

function hitFrom(title: unknown, url: unknown, snippet: unknown): LibraryWebHit | null {
  if (typeof title !== "string" || typeof url !== "string" || !isPublicHttpUrl(url)) return null;
  const clean = htmlToPlain(title).slice(0, 160);
  return clean ? { title: clean, url, snippet: typeof snippet === "string" ? htmlToPlain(snippet).slice(0, 300) : "" } : null;
}

/** Serper (Google results): `{ organic: [{ title, link, snippet }] }`. */
export function parseSerperJson(body: unknown, max = 10): LibraryWebHit[] {
  const organic = (body as { organic?: unknown } | null)?.organic;
  if (!Array.isArray(organic)) return [];
  return organic
    .map((row: { title?: unknown; link?: unknown; snippet?: unknown }) => hitFrom(row?.title, row?.link, row?.snippet))
    .filter((hit): hit is LibraryWebHit => Boolean(hit))
    .slice(0, max);
}

/** Brave Search: `{ web: { results: [{ title, url, description }] } }` (description carries <strong> marks). */
export function parseBraveJson(body: unknown, max = 10): LibraryWebHit[] {
  const results = (body as { web?: { results?: unknown } } | null)?.web?.results;
  if (!Array.isArray(results)) return [];
  return results
    .map((row: { title?: unknown; url?: unknown; description?: unknown }) => hitFrom(row?.title, row?.url, row?.description))
    .filter((hit): hit is LibraryWebHit => Boolean(hit))
    .slice(0, max);
}

export function parseLibrarySummary(raw: string): string {
  const json = extractJson(raw);
  const fromJson =
    json && typeof json === "object" && typeof (json as { summary?: unknown }).summary === "string"
      ? (json as { summary: string }).summary.trim()
      : "";
  if (fromJson) return fromJson.slice(0, LIBRARY_SUMMARY_MAX);
  const text = raw.trim();
  if (!text || text.startsWith("{")) throw new Error("AI chưa tóm tắt được tài liệu này. Thử lại.");
  return text.slice(0, LIBRARY_SUMMARY_MAX);
}
