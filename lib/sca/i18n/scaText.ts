import { sca } from "./scaModule";
import { makeScaTr, msgId, readStoredScaLang, type ScaLang, type ScaTr } from "./core";

/** `locales/i18n` `t()` for the `sca` section only. The platform dictionary and `window` stay on the web (T1.1). */
function baseT(section: string, key: string, locale: "vi" | "en" | "default"): string {
  if (section !== "sca") return key;
  const entry = (sca as Record<string, { default?: string; en?: string; vi?: string } | undefined>)[key];
  if (!entry) return key;
  return entry[locale] ?? entry.default ?? key;
}

/**
 * SCA texts for code that runs outside React render (fetch helpers, error fallbacks). `ScaI18nProvider` keeps the
 * active translator here; before it mounts, the stored language is used (Vietnamese / English only).
 */
let active: { lang: ScaLang | null; tr: ScaTr } | null = null;

export function setActiveScaTr(lang: ScaLang | null, tr: ScaTr): void {
  active = { lang, tr };
}

function current(): { lang: ScaLang | null; tr: ScaTr } {
  if (active) return active;
  const lang = readStoredScaLang();
  return { lang, tr: makeScaTr(lang, undefined) };
}

/** A `sca` dictionary text in the SCA language. */
export function scaText(key: string): string {
  return current().tr(msgId("sca", key), baseT("sca", key, "vi"), baseT("sca", key, "en"));
}

const VIETNAMESE = /[ăâđêôơưàáạảãằắặẳẵầấậẩẫèéẹẻẽềếệểễìíịỉĩòóọỏõồốộổỗờớợởỡùúụủũừứựửữỳýỵỷỹ]/i;

/**
 * Message to show for an error. Server messages are written in Vietnamese, so in any other language a Vietnamese
 * message gives way to the module's own text for `fallbackKey`.
 */
export function scaErrorText(error: unknown, fallbackKey = "errorGeneric"): string {
  const message = error instanceof Error ? error.message : typeof error === "string" ? error : "";
  const { lang } = current();
  if (!message.trim() || (lang && lang !== "vi" && VIETNAMESE.test(message))) return scaText(fallbackKey);
  return message;
}
