import type { ScaSavedField } from "./types";

export type CounselHistoryEntry = {
  id: string;
  at: string;
  advisor: string;
  mode: "single" | "council";
  situation: string;
  move: string;
  avoid: string;
  ask: string;
  steps?: { question: string; answer: string }[];
};

const KEY = "counsel_plans";

export function readCounselHistory(fields: ScaSavedField[]): CounselHistoryEntry[] {
  const raw = fields.find((f) => f.key === KEY)?.value?.trim() ?? "";
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item): item is CounselHistoryEntry => Boolean(item && typeof item === "object" && (item as CounselHistoryEntry).id))
      .slice(0, 40);
  } catch {
    return [];
  }
}

export function writeCounselHistory(entries: CounselHistoryEntry[]): ScaSavedField {
  return {
    key: KEY,
    value: JSON.stringify(entries.slice(0, 40)),
    kind: "hypothesis",
    excerpt: "counsel_history",
  };
}

export function newCounselHistoryId(): string {
  return `p${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
}
