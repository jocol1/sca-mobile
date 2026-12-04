import { useCallback } from "react";
import { msgId } from "./core";
import { sca } from "./scaModule";
import { smartContact } from "./smartContact";
import { scaText } from "./scaText";

type Entry = { default?: string; en?: string; vi?: string };
const SECTIONS: Record<string, Record<string, Entry | undefined>> = { sca, smartContact };

/** `t(section, key)` of the web dictionary, for the two sections this app carries. T5.4 swaps in the language provider. */
export function useTranslation() {
  const t = useCallback((section: string, key: string): string => {
    if (section === "sca") return scaText(key);
    const entry = SECTIONS[section]?.[key];
    return entry?.vi ?? entry?.default ?? msgId(section, key);
  }, []);
  return { t };
}
