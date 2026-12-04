import { extractJson } from "../core/extractJson.ts";

/**
 * Smart Contact AI has its own display language, separate from the Platform locale.
 * Tiếng Việt and English are built in (`locales/`); the user may pick another language, which AI translates once
 * and the module stores for everyone.
 */
export const SCA_STANDARD_LANGS = ["vi", "en"] as const;
export const SCA_AI_LANGS = ["zh", "ja", "ko", "th", "fr"] as const;
export const SCA_LANGS = [...SCA_STANDARD_LANGS, ...SCA_AI_LANGS] as const;

export type ScaStandardLang = (typeof SCA_STANDARD_LANGS)[number];
export type ScaAiLang = (typeof SCA_AI_LANGS)[number];
export type ScaLang = (typeof SCA_LANGS)[number];

/** Shown in the language picker in each language's own script. */
export const SCA_LANG_NATIVE: Record<ScaLang, string> = {
  vi: "Tiếng Việt",
  en: "English",
  zh: "中文",
  ja: "日本語",
  ko: "한국어",
  th: "ภาษาไทย",
  fr: "Français",
};

/** English name of each language, used in AI instructions. */
export const SCA_LANG_ENGLISH: Record<ScaLang, string> = {
  vi: "Vietnamese",
  en: "English",
  zh: "Simplified Chinese",
  ja: "Japanese",
  ko: "Korean",
  th: "Thai",
  fr: "French",
};

/** Dictionary sections that belong to the module; every other section keeps the Platform locale. */
export const SCA_I18N_SECTIONS = ["sca", "smartContact"] as const;

export function isScaLang(value: unknown): value is ScaLang {
  return typeof value === "string" && (SCA_LANGS as readonly string[]).includes(value);
}

export function isAiLang(value: unknown): value is ScaAiLang {
  return typeof value === "string" && (SCA_AI_LANGS as readonly string[]).includes(value);
}

/** Labels of the SCA Sidebar 2 entries live in the shared "nav" section under these keys. */
export function isScaNavKey(key: string): boolean {
  return key.startsWith("sca");
}

/** Module texts, plus the SCA entries of the shared navigation labels. */
export function followsScaLang(section: string, key: string): boolean {
  return (SCA_I18N_SECTIONS as readonly string[]).includes(section) || (section === "nav" && isScaNavKey(key));
}

export function msgId(section: string, key: string): string {
  return `${section}.${key}`;
}

/** Last SCA language, readable outside the module (Sidebar 2 renders in the shell, not inside SCA pages). */
export const SCA_LANG_STORAGE_KEY = "sca-locale";
export const SCA_LANG_EVENT = "sca-locale-change";

export function readStoredScaLang(): ScaLang | null {
  try {
    const value = typeof window === "undefined" ? null : window.localStorage.getItem(SCA_LANG_STORAGE_KEY);
    return isScaLang(value) ? value : null;
  } catch {
    return null;
  }
}

export function storeScaLang(lang: ScaLang): void {
  try {
    window.localStorage.setItem(SCA_LANG_STORAGE_KEY, lang);
  } catch {
    /* private mode: the setting still applies from the server */
  }
  window.dispatchEvent(new CustomEvent(SCA_LANG_EVENT, { detail: lang }));
}

// ── AI translation of the added languages ─────────────────────────────────────────────

/** FNV-1a over "vi␀en": a translation made from an older source text no longer matches and is redone. */
export function sourceHash(vi: string, en: string): string {
  let hash = 0x811c9dc5;
  const input = `${vi}\u0000${en}`;
  for (let index = 0; index < input.length; index += 1) {
    hash ^= input.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, "0");
}

/** `{name}`-style slots, distinct and sorted, so a translation can be checked against its source. */
export function placeholdersOf(text: string): string[] {
  return [...new Set(text.match(/\{[A-Za-z0-9_]+\}/g) ?? [])].sort();
}

/** Keys with no stored translation, or one made from an older source (hash differs), in catalog order. */
export function keysToTranslate(catalog: readonly { id: string; hash: string }[], saved: ReadonlyMap<string, string>): string[] {
  return catalog.filter((entry) => saved.get(entry.id) !== entry.hash).map((entry) => entry.id);
}

/**
 * AI answer `{"translations":{"sca.key":"…"}}` → only the keys that were asked for, non-empty,
 * with exactly the placeholders of their source. Anything else is dropped and asked again later.
 */
export function parseTranslationBatch(raw: string, expected: ReadonlyMap<string, string>): Record<string, string> {
  const parsed = extractJson(raw) as { translations?: unknown } | null;
  const map = parsed && typeof parsed === "object" && parsed.translations && typeof parsed.translations === "object" ? (parsed.translations as Record<string, unknown>) : {};
  const out: Record<string, string> = {};
  for (const [id, source] of expected) {
    const value = map[id];
    if (typeof value !== "string" || !value.trim()) continue;
    const text = value.trim().slice(0, 2000);
    if (placeholdersOf(text).join("|") !== placeholdersOf(source).join("|")) continue;
    out[id] = text;
  }
  return out;
}

export const SCA_TRANSLATION_STATUSES = ["ai_draft", "reviewed", "approved"] as const;
export type ScaTranslationStatus = (typeof SCA_TRANSLATION_STATUSES)[number];

/** Text in the SCA language: `id` names it in the translation store, `vi` / `en` are the built-in sources. */
export type ScaTr = (id: string, vi: string, en: string) => string;

/**
 * vi / en come from the code; an added language uses its stored AI translation and English until one exists.
 * null (no setting yet) keeps the Vietnamese source.
 */
export function makeScaTr(lang: ScaLang | null, translations: Readonly<Record<string, string>> | undefined): ScaTr {
  if (!lang || lang === "vi") return (_id, vi) => vi;
  if (lang === "en") return (_id, _vi, en) => en;
  return (id, _vi, en) => translations?.[id] ?? en;
}
