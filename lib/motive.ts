import { motiveBand } from "./theme";

export function motiveTags(raw: string): string[] {
  return raw
    .split(/[,;·|/]+/)
    .map((item) => item.trim())
    .filter(Boolean);
}

export function bandHits(tags: string[]): Set<string> {
  const lower = tags.map((tag) => tag.toLowerCase());
  const hits = new Set<string>();
  for (const band of motiveBand) {
    if (band.tags.some((tag) => lower.includes(tag.toLowerCase()))) hits.add(band.id);
  }
  return hits;
}

export function tagsOnBand(tags: string[], bandId: string): string[] {
  const band = motiveBand.find((row) => row.id === bandId);
  if (!band) return [];
  const allowed = new Set(band.tags.map((tag) => tag.toLowerCase()));
  return tags.filter((tag) => allowed.has(tag.toLowerCase()));
}
