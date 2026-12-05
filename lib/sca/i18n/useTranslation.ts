import { useCallback } from "react";
import { msgId } from "./core";
import { sca } from "./scaModule";
import { smartContact } from "./smartContact";
import { scaText } from "./scaText";
import { useAppLang } from "./lang";

type Entry = { default?: string; en?: string; vi?: string };
const SECTIONS: Record<string, Record<string, Entry | undefined>> = { sca, smartContact };

/** `t(section, key)` of the web dictionary, for the two sections this app carries, in the app language. */
export function useTranslation() {
  const lang = useAppLang();
  const t = useCallback(
    (section: string, key: string): string => {
      if (section === "sca") return scaText(key);
      const entry = SECTIONS[section]?.[key];
      return entry?.[lang] ?? entry?.default ?? msgId(section, key);
    },
    [lang],
  );
  return { t, lang };
}
