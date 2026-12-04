import {
  MOTIVE_LEVELS,
  parseMotiveNeeds,
  storedMotiveLabel,
  type MotiveLevelId,
} from "./motiveNeeds";

/** Labels (VI) from a free-text motive field — kept for older callers/tests. */
export function motiveTags(raw: string): string[] {
  return parseMotiveNeeds(raw).tags.map(storedMotiveLabel);
}

export function bandHits(tags: string[]): Set<MotiveLevelId> {
  const parsed = parseMotiveNeeds(tags.join(", "));
  const hits = new Set<MotiveLevelId>();
  for (const level of MOTIVE_LEVELS) {
    if (level.tags.some((id) => parsed.tags.includes(id))) hits.add(level.id);
  }
  return hits;
}

export function tagsOnBand(tags: string[], bandId: MotiveLevelId): string[] {
  const level = MOTIVE_LEVELS.find((row) => row.id === bandId);
  if (!level) return [];
  const allowed = new Set(level.tags);
  return parseMotiveNeeds(tags.join(", "))
    .tags.filter((id) => allowed.has(id))
    .map(storedMotiveLabel);
}
