export const POWER_GROUP_PREVIEW_MAX = 3;

export type PowerGroupPreview = {
  shown: string[];
  rest: number;
  total: number;
};

export type PowerGroupFilter = "all" | "known" | "unknown";

function filledNames(names: string[]): string[] {
  return names.map((name) => name.trim()).filter(Boolean);
}

/** Circle stays a fixed size: the diagram only needs the filled count. */
export function powerGroupCount(names: string[]): number {
  return filledNames(names).length;
}

/** How many people in the group already have a dossier. */
export function powerGroupStats(
  names: string[],
  isKnown?: (name: string) => boolean,
): { total: number; known: number; unknown: number; shown: string[] } {
  const shown = filledNames(names);
  const known = isKnown ? shown.filter((name) => isKnown(name)).length : 0;
  return { total: shown.length, known, unknown: shown.length - known, shown };
}

/** Hover / quick view: at most three names, the rest become "+N". */
export function powerGroupPreview(names: string[], max = POWER_GROUP_PREVIEW_MAX): PowerGroupPreview {
  const filled = filledNames(names);
  const shown = filled.slice(0, Math.max(0, max));
  return { shown, rest: Math.max(0, filled.length - shown.length), total: filled.length };
}

export function filterPowerGroupRows(
  names: string[],
  query: string,
  kind: PowerGroupFilter,
  isKnown: (name: string) => boolean,
): { name: string; index: number }[] {
  const needle = query.trim().toLowerCase();
  return names
    .map((name, index) => ({ name, index }))
    .filter(({ name }) => {
      const trimmed = name.trim();
      if (!trimmed) return kind === "all";
      if (needle && !name.toLowerCase().includes(needle)) return false;
      if (kind === "known") return isKnown(trimmed);
      if (kind === "unknown") return !isKnown(trimmed);
      return true;
    });
}
