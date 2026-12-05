import { useMemo } from "react";
import { makeScaTr } from "./core";
import { useAppLang } from "./lang";

/** `useScaTr` of the web `ScaI18nProvider`, in the app language (Tiếng Việt / English). */
export function useScaTr() {
  const lang = useAppLang();
  return useMemo(() => makeScaTr(lang, undefined), [lang]);
}
