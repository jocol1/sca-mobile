import type { ScaDossier } from "../types.ts";
import { dossierHeadline } from "./person.ts";

/**
 * Question and request words, not things to look for: "ai tên Dũng ở Đà Nẵng" → dũng, đà, nẵng;
 * "tôi muốn tuyển xây dựng" → xây, dựng; "bên source có đó" → nothing (the place is not a keyword).
 */
const STOP_WORDS = new Set([
  "ai", "tên", "là", "ở", "tại", "người", "nào", "có", "không", "tìm", "cho", "tôi", "mình", "những", "các",
  "của", "và", "với", "làm", "đang", "anh", "chị", "em", "ông", "bà", "cô", "chú", "bác", "gì", "đâu", "?",
  "muốn", "cần", "tuyển", "kiếm", "thêm", "giúp", "xem", "thử", "hỏi", "thì", "sao", "vậy", "nhé", "nha", "ạ", "đi",
  "đó", "này", "kia", "về", "bên", "trong", "được", "hay", "hoặc", "ngành", "nghề", "lĩnh", "vực", "mảng",
  "source", "nguồn", "smart", "danh", "bạ", "liên", "hệ", "contact",
]);

/** Short keywords ("it", "hr", "pr") must be a whole word, or "it" would match "kitchen" and "Smith". */
const WHOLE_WORD_MAX = 3;

const SEARCH_LIMIT = 20;

function fold(text: string): string {
  return text.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/đ/g, "d").replace(/Đ/g, "D").toLowerCase();
}

function hasAccent(word: string): boolean {
  return fold(word) !== word.toLowerCase();
}

export function searchTerms(query: string): string[] {
  const words = query
    .normalize("NFC")
    .toLowerCase()
    .split(/[\s,.;:!?"'()]+/)
    .map((word) => word.trim())
    .filter(Boolean);
  const terms = words.filter((word) => !STOP_WORDS.has(word));
  // "Anh Ba ở đâu" leaves nothing once titles go; search the words then.
  return [...new Set(terms.length > 0 ? terms : words)];
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function containsTerm(haystack: string, term: string): boolean {
  if (term.length > WHOLE_WORD_MAX) return haystack.includes(term);
  return new RegExp(`(^|[^\\p{L}\\p{N}])${escapeRegExp(term)}($|[^\\p{L}\\p{N}])`, "u").test(haystack);
}

/** How many terms the text contains, with the accent rule above. */
export function countTermHits(raw: string, terms: string[]): number {
  const text = raw.normalize("NFC");
  const lower = text.toLowerCase();
  const folded = fold(text);
  return terms.filter((term) => containsTerm(hasAccent(term) ? lower : folded, term)).length;
}

/**
 * Several searches for the same need (the words, then synonyms like "sale" → "kinh doanh"), as one:
 * people matching all terms of any search first, each person once.
 */
export function mergeSearches<T>(results: { items: T[]; exact: boolean }[], keyOf: (item: T) => string): { items: T[]; exact: boolean } {
  const exact = results.some((result) => result.exact);
  const seen = new Set<string>();
  const items: T[] = [];
  for (const result of results) {
    if (exact && !result.exact) continue;
    for (const item of result.items) {
      const key = keyOf(item);
      if (seen.has(key)) continue;
      seen.add(key);
      items.push(item);
    }
  }
  return { items: items.slice(0, SEARCH_LIMIT), exact };
}

/** People matching all terms if any do, otherwise the closest partial matches. */
export function pickMatches<T>(scored: { item: T; hits: number }[], termCount: number): { items: T[]; exact: boolean } {
  const ranked = scored.filter((row) => row.hits > 0).sort((left, right) => right.hits - left.hits);
  const exact = ranked.filter((row) => row.hits === termCount);
  const picked = exact.length > 0 ? exact : ranked;
  return { items: picked.slice(0, SEARCH_LIMIT).map((row) => row.item), exact: exact.length > 0 };
}

export type ScaSearchResult = { dossiers: ScaDossier[]; exact: boolean };

/**
 * Quick search over every field of every dossier.
 * Typed with accents ("Dũng") matches exactly; typed without ("dung") also matches Dũng, Dung, Dụng.
 * People matching all terms come first; if nobody does, the closest partial matches are returned.
 */
export function searchDossiers(dossiers: ScaDossier[], query: string): ScaSearchResult {
  const terms = searchTerms(query);
  if (terms.length === 0) return { dossiers: [], exact: false };
  const scored = dossiers.map((dossier) => ({
    item: dossier,
    hits: countTermHits(
      [dossier.displayName, dossierHeadline(dossier), ...dossier.fields.map((field) => field.value)].join("\n"),
      terms,
    ),
  }));
  const { items, exact } = pickMatches(scored, terms.length);
  return { dossiers: items, exact };
}

/** A Contact Sources person found by quick search; opens at /smart-contact/contacts?open=source:ref. */
export type ScaSourceHit = {
  source: string;
  source_ref: string;
  full_name: string;
  nickname: string | null;
  job_title: string | null;
  company: string | null;
  city: string | null;
};

export function sourceHitKey(hit: Pick<ScaSourceHit, "source" | "source_ref">): string {
  return `${hit.source}:${hit.source_ref}`;
}
