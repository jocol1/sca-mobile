const FIELD_KEYS = [
  "alias",
  "full_name",
  "phone",
  "email",
  "birth_date",
  "company",
  "title",
  "sector",
  "hometown",
  "position",
  "capability",
  "experience",
  "achievement",
  "personal_note",
  "introducer",
  "motive",
  "benefit",
  "driver",
  "priority",
  "communication",
  "personality",
  "decision_style",
  "strength",
  "risk",
  "on_opportunity",
  "on_pressure",
  "on_conflict",
  "relationship_style",
  "psych_shift",
  "approver",
  "respected",
  "advisor",
  "aligned",
  "rival",
  "trusted",
  "mentioned",
  "interaction",
  "upcoming",
  "strategy",
  "trust_building",
  "opportunity",
  "counsel",
  "counsel_situation",
  "counsel_move",
  "counsel_avoid",
  "counsel_ask",
  "library_doc",
  "life_event",
] as const;

export function extractSystemPrompt(): string {
  return [
    "Bạn là trợ lý Smart Contact. Tách thông tin một người từ ghi chú tiếng Việt.",
    "Trả về JSON object dạng {\"fields\":[{\"key\":\"...\",\"value\":\"...\",\"kind\":\"fact\",\"excerpt\":\"...\"}]}.",
    `key chỉ thuộc: ${FIELD_KEYS.join(", ")}.`,
    "kind là fact | observation | hypothesis. excerpt là đoạn ngắn lấy từ ghi chú.",
    "Chỉ điền trường chắc chắn. Bỏ trống nếu không có. Luôn cố lấy full_name hoặc alias và phone nếu có.",
  ].join(" ");
}

export type DraftField = { id: string; key: string; value: string; kind: string; excerpt: string };

export function parseExtractJson(text: string): DraftField[] {
  const cleaned = text.trim().replace(/^```json\s*/i, "").replace(/```$/i, "").trim();
  let parsed: unknown;
  try {
    parsed = JSON.parse(cleaned);
  } catch {
    const match = cleaned.match(/\{[\s\S]*\}/);
    if (!match) return [];
    try {
      parsed = JSON.parse(match[0]);
    } catch {
      return [];
    }
  }
  const rows = Array.isArray(parsed)
    ? parsed
    : Array.isArray((parsed as { fields?: unknown })?.fields)
      ? (parsed as { fields: unknown[] }).fields
      : [];
  const allowed = new Set<string>(FIELD_KEYS);
  const out: DraftField[] = [];
  for (const row of rows) {
    if (!row || typeof row !== "object") continue;
    const item = row as Record<string, unknown>;
    const key = String(item.key ?? "").trim();
    const value = String(item.value ?? "").trim().slice(0, 500);
    if (!key || !value || !allowed.has(key)) continue;
    const kind = ["fact", "observation", "hypothesis"].includes(String(item.kind)) ? String(item.kind) : "fact";
    out.push({
      id: `ai-${key}-${out.length}`,
      key,
      value,
      kind,
      excerpt: String(item.excerpt ?? "").trim().slice(0, 200),
    });
    if (out.length >= 40) break;
  }
  return out;
}
