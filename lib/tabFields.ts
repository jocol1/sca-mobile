import type { ScaDossier, ScaTabId } from "./types";
import { SCA_CARD_KEYS, SCA_WIDE_KEYS } from "./types";

/** 8 mục hồ sơ — key theo brief CRM SCA (đủ để đếm progress + render empty). */
export const TAB_KEYS: Record<ScaTabId, string[]> = {
  profile: [...SCA_CARD_KEYS, "position", ...SCA_WIDE_KEYS, "strength", "risk", "personal_note"],
  personality: [
    "communication",
    "personality",
    "decision_style",
    "on_opportunity",
    "on_pressure",
    "on_conflict",
    "relationship_style",
    "psych_shift",
  ],
  motive: ["motive", "benefit", "driver", "priority"],
  relations: ["approver", "respected", "advisor", "aligned", "introducer", "rival", "trusted", "mentioned"],
  history: ["interaction", "upcoming"],
  strategy: ["strategy", "trust_building", "opportunity", "counsel"],
  counsel: ["counsel_situation", "counsel_move", "counsel_avoid", "counsel_ask"],
  library: ["library_doc", "life_event"],
};

export function fieldsForTab(dossier: ScaDossier, tab: ScaTabId) {
  const keys = new Set(TAB_KEYS[tab]);
  return dossier.fields.filter((field) => keys.has(field.key) && field.value.trim());
}

export function fieldValue(dossier: ScaDossier, key: string): string {
  return dossier.fields.find((field) => field.key === key)?.value.trim() ?? "";
}

export function fieldValues(dossier: ScaDossier, key: string): string[] {
  return dossier.fields.filter((field) => field.key === key && field.value.trim()).map((field) => field.value);
}

export function tabsStarted(dossier: ScaDossier): number {
  return (Object.keys(TAB_KEYS) as ScaTabId[]).filter((tab) => fieldsForTab(dossier, tab).length > 0).length;
}
