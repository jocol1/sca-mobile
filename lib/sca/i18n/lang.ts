import AsyncStorage from "@react-native-async-storage/async-storage";
import { useSyncExternalStore } from "react";
import { SCA_LANG_STORAGE_KEY, makeScaTr, type ScaStandardLang } from "./core";
import { setActiveScaTr } from "./scaText";

/**
 * The app language (Tiếng Việt / English), kept on the device under the web key `sca-locale`.
 * One value for the whole app: SCA dictionary texts, `lib/strings` and server error fallbacks.
 */
export type AppLang = ScaStandardLang;

let lang: AppLang = "vi";
const listeners = new Set<() => void>();

function apply(next: AppLang) {
  lang = next;
  setActiveScaTr(next, makeScaTr(next, undefined));
  listeners.forEach((listener) => listener());
}

export function getAppLang(): AppLang {
  return lang;
}

/** Read the saved choice once at start-up; Vietnamese until then or when nothing is saved. */
export async function loadAppLang(): Promise<void> {
  const saved = await AsyncStorage.getItem(SCA_LANG_STORAGE_KEY).catch(() => null);
  apply(saved === "en" ? "en" : "vi");
}

export function setAppLang(next: AppLang): void {
  if (next === lang) return;
  apply(next);
  void AsyncStorage.setItem(SCA_LANG_STORAGE_KEY, next).catch(() => undefined);
}

export function useAppLang(): AppLang {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => lang,
    () => lang,
  );
}
