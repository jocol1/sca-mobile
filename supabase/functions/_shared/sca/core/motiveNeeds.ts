import { SCA_VALUE_MAX } from "../constants.ts";

/**
 * Extended Maslow needs on the "Động cơ & lợi ích" tab.
 * Stored in the existing `motive` / `benefit` text fields so AI, overview and old dossiers keep working:
 *   motive = selected need labels ("Tài chính, Bảo vệ, Địa vị")
 *   benefit = leftover free text (old notes that are not a known tag)
 */
export const MOTIVE_TAG_IDS = [
  // Tier 6 · Siêu việt
  "contribute",
  "help",
  "inspire",
  "share",
  "legacy",
  // Tier 5 · Tự thể hiện
  "growth",
  "create",
  "conquer",
  "explore",
  "passion",
  // Tier 4 · Tôn trọng
  "recognition",
  "fame",
  "status",
  "achieve",
  "confidence",
  // Tier 3 · Xã hội
  "love",
  "relation",
  "family",
  "colleague",
  "community",
  // Tier 2 · An toàn
  "money",
  "job",
  "insurance",
  "security",
  "stable",
  // Tier 1 · Sinh lý
  "eat",
  "rest",
  "health",
  "shelter",
  "sex",
  // Older values: no box on the pyramid any more, but a saved one is still read and kept.
  "spirit",
  "knowledge",
  "power",
  "wealth",
  "enjoy",
  "freedom",
] as const;

export type MotiveTagId = (typeof MOTIVE_TAG_IDS)[number];

export const MOTIVE_LEVEL_IDS = ["transcend", "actualize", "esteem", "belong", "safety", "material"] as const;
export type MotiveLevelId = (typeof MOTIVE_LEVEL_IDS)[number];

export type MotiveLevelDef = {
  id: MotiveLevelId;
  n: 1 | 2 | 3 | 4 | 5 | 6;
  /** Five values per tier; the first MOTIVE_SHOWN are always shown, the rest open with "⋯". */
  tags: readonly [MotiveTagId, MotiveTagId, MotiveTagId, MotiveTagId, MotiveTagId];
};

/** How many values of a tier show before "⋯" is pressed. */
export const MOTIVE_SHOWN = 3;

/** Top of the pyramid first (6 → 1): Siêu việt, Tự thể hiện, Tôn trọng, Xã hội, An toàn, Sinh lý. */
export const MOTIVE_LEVELS: readonly MotiveLevelDef[] = [
  { id: "transcend", n: 6, tags: ["contribute", "help", "inspire", "share", "legacy"] },
  { id: "actualize", n: 5, tags: ["growth", "create", "conquer", "explore", "passion"] },
  { id: "esteem", n: 4, tags: ["recognition", "fame", "status", "achieve", "confidence"] },
  { id: "belong", n: 3, tags: ["love", "relation", "family", "colleague", "community"] },
  { id: "safety", n: 2, tags: ["money", "job", "insurance", "security", "stable"] },
  { id: "material", n: 1, tags: ["eat", "rest", "health", "shelter", "sex"] },
];

/** The 30 boxes on the pyramid, 5 per tier. */
export const MOTIVE_PYRAMID_TAGS: MotiveTagId[] = MOTIVE_LEVELS.flatMap((level) => [...level.tags]);

/** Common words: never picked out of a free sentence, only read when written as a label. */
const NOT_IN_SENTENCES = new Set<MotiveTagId>(["growth", "job", "community", "share", "help", "explore", "sex"]);

/** First alias is the stored Vietnamese label — stable regardless of UI language. Old labels stay as later aliases. */
const TAG_ALIASES: Record<MotiveTagId, readonly string[]> = {
  contribute: ["Cống hiến", "Contribution", "Sứ mệnh", "Mission"],
  help: ["Giúp đỡ", "Helping"],
  inspire: ["Truyền cảm hứng", "Inspiring", "Dìu dắt", "Mentoring"],
  share: ["Chia sẻ", "Sharing"],
  legacy: ["Di sản", "Legacy"],
  growth: ["Phát triển", "Growth", "Phát triển bản thân", "Self growth"],
  create: ["Sáng tạo", "Creativity"],
  conquer: ["Chinh phục", "Conquering"],
  explore: ["Khám phá", "Exploring"],
  passion: ["Đam mê", "Passion"],
  recognition: ["Công nhận", "Recognition", "Được ghi nhận", "Được tôn trọng", "Respect"],
  fame: ["Danh tiếng", "Danh vọng", "Fame"],
  status: ["Địa vị", "Status"],
  achieve: ["Thành tựu", "Achievement"],
  confidence: ["Tự tin", "Confidence"],
  love: ["Tình yêu", "Love"],
  relation: ["Tình bạn", "Bạn bè", "Friends", "Quan hệ", "Relationships", "Mối quan hệ"],
  family: ["Gia đình", "Family"],
  colleague: ["Đồng nghiệp", "Colleagues"],
  community: ["Cộng đồng", "Community", "Thuộc cộng đồng"],
  money: ["Tài chính", "Finance", "Tiền bạc", "Tiền", "Money"],
  job: ["Việc làm", "Job security", "Job"],
  insurance: ["Bảo hiểm", "Insurance"],
  security: ["An ninh", "Security", "Bảo vệ", "Protection"],
  stable: ["Ổn định", "Stability"],
  eat: ["Ăn uống", "Food"],
  rest: ["Ngủ nghỉ", "Rest", "Nghỉ ngơi"],
  health: ["Sức khỏe", "Health"],
  shelter: ["Nhà ở", "Shelter", "Chỗ ở"],
  sex: ["Tình dục", "Sex"],
  spirit: ["Tâm linh", "Spiritual"],
  knowledge: ["Tri thức", "Knowledge"],
  power: ["Quyền lực", "Power"],
  wealth: ["Tài sản", "Wealth", "Assets"],
  enjoy: ["Hưởng thụ", "Enjoyment"],
  freedom: ["Tự do", "Freedom"],
};

const TAGS_LINE = /^\s*tags\s*[:\-]\s*(.*)$/i;

export type MotiveNeeds = { tags: MotiveTagId[]; note: string };

function uniqueTags(ids: MotiveTagId[]): MotiveTagId[] {
  const wanted = new Set(ids);
  return MOTIVE_TAG_IDS.filter((id) => wanted.has(id));
}

function matchToken(raw: string): MotiveTagId | null {
  const token = raw.trim();
  if (!token) return null;
  const lower = token.toLowerCase();
  for (const id of MOTIVE_TAG_IDS) {
    if (id === lower) return id;
    if (TAG_ALIASES[id].some((alias) => alias.toLowerCase() === lower)) return id;
  }
  return null;
}

function readTagsLine(text: string): MotiveTagId[] {
  return text
    .split(/[,;·|/]+/)
    .map(matchToken)
    .filter((id): id is MotiveTagId => id != null);
}

export function parseMotiveNeeds(value: string): MotiveNeeds {
  const tags: MotiveTagId[] = [];
  const leftover: string[] = [];
  for (const line of value.split(/\n/)) {
    const tagged = TAGS_LINE.exec(line);
    if (tagged) {
      tags.push(...readTagsLine(tagged[1]));
      continue;
    }
    const parts = line.split(/[,;]+/);
    const unmatched: string[] = [];
    let hit = false;
    for (const part of parts) {
      const id = matchToken(part);
      if (id) {
        tags.push(id);
        hit = true;
      } else if (part.trim()) unmatched.push(part.trim());
    }
    if (unmatched.length) leftover.push(hit ? unmatched.join(", ") : line);
  }
  while (leftover.length > 0 && !leftover[0].trim()) leftover.shift();
  while (leftover.length > 0 && !leftover[leftover.length - 1].trim()) leftover.pop();
  return { tags: uniqueTags(tags), note: leftover.join("\n").trim() };
}

export function parseMotiveFields(motive: string, benefit: string): MotiveNeeds {
  const fromMotive = parseMotiveNeeds(motive);
  const fromBenefit = parseMotiveNeeds(benefit);
  return {
    tags: uniqueTags([...fromMotive.tags, ...fromBenefit.tags]),
    note: [fromMotive.note, fromBenefit.note].filter(Boolean).join("\n").trim(),
  };
}

export function storedMotiveLabel(id: MotiveTagId): string {
  return TAG_ALIASES[id][0];
}

export function formatMotiveFields(tags: readonly MotiveTagId[], note: string, max = SCA_VALUE_MAX): { motive: string; benefit: string } {
  const labels = uniqueTags([...tags]).map(storedMotiveLabel);
  const leftover = note.trim();
  if (labels.length === 0) return { motive: leftover.slice(0, max), benefit: "" };
  return { motive: labels.join(", ").slice(0, max), benefit: leftover.slice(0, max) };
}

export function displayMotiveNeeds(motive: string, benefit: string, label: (id: MotiveTagId) => string): string {
  const { tags, note } = parseMotiveFields(motive, benefit);
  return [tags.map(label).join(", "), note].filter(Boolean).join(" · ");
}

export function hasMotiveNeeds(value: MotiveNeeds): boolean {
  return value.tags.length > 0 || Boolean(value.note.trim());
}

/** Tags named in free text — comma lists first, then labels buried in a sentence. */
export function extractMotiveTags(text: string): MotiveTagId[] {
  const parsed = parseMotiveNeeds(text).tags;
  if (parsed.length) return parsed;
  const lower = text.toLowerCase();
  return MOTIVE_PYRAMID_TAGS.filter((id) => !NOT_IN_SENTENCES.has(id) && TAG_ALIASES[id].some((alias) => alias.length >= 4 && lower.includes(alias.toLowerCase())));
}

/** Pending AI đề xuất for the pyramid (motive + benefit). */
export function readMotiveSuggestion(proposals: { id: string; key: string; value: string }[]): MotiveNeeds & { ids: string[] } {
  const rows = proposals.filter((row) => row.key === "motive" || row.key === "benefit");
  const combined = rows.map((row) => row.value).join("\n");
  const parsed = parseMotiveNeeds(combined);
  return { tags: uniqueTags([...parsed.tags, ...extractMotiveTags(combined)]), note: parsed.note, ids: rows.map((row) => row.id) };
}

export function applyMotiveSuggestion(current: MotiveNeeds, suggestion: MotiveNeeds): MotiveNeeds {
  return {
    tags: uniqueTags([...current.tags, ...suggestion.tags]),
    note: current.note.trim() || suggestion.note.trim(),
  };
}
