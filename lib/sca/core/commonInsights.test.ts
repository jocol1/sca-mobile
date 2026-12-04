import assert from "node:assert/strict";
import { test } from "node:test";
import { compactInsightCard, parseCommonInsights } from "./commonInsights";
import type { ScaDossier } from "../types";

const A = "669ceb71-28cb-452a-a645-31f8587d824a";
const B = "b476f253-1ba5-4bfa-aafe-7a38424f2379";

test("keeps a shared hobby and a buy/sell land opportunity, drops unknown ids", () => {
  const raw = JSON.stringify({
    similarities: [
      { who: [A, B], point: "Cùng thích golf", why: "cả hai ghi chơi golf cuối tuần" },
      { who: [A, B], point: "Cùng thích cafe", why: "cả hai hay uống cafe" },
    ],
    opportunities: [
      { who: [A, B], point: "Mua-bán đất", why: "A muốn mua đất, B đang bán đất nền" },
      { who: [A, "nope"], point: "bỏ", why: "id giả" },
    ],
  });
  const parsed = parseCommonInsights(raw, new Set([A, B]));
  assert.deepEqual(parsed.similarities.map((row) => row.point), ["Cùng thích golf", "Cùng thích cafe"]);
  assert.deepEqual(parsed.opportunities.map((row) => row.point), ["Mua-bán đất"]);
  assert.deepEqual(parsed.opportunities[0]?.who, [A, B]);
});

test("empty or broken model output is just empty lists", () => {
  assert.deepEqual(parseCommonInsights("không phải json", new Set([A])), { similarities: [], opportunities: [] });
});

test("the insight card keeps hobby wording and buy/sell intent from source text", () => {
  const dossier: ScaDossier = {
    id: A,
    displayName: "Nam",
    sourceText: "Muốn mua đất nền. Hay chơi golf cuối tuần.",
    createdAt: "2026-10-21T00:00:00Z",
    fields: [{ key: "personal_note", value: "Thích golf", kind: "fact", excerpt: "" }],
  };
  const card = compactInsightCard(dossier);
  assert.match(card, /muốn mua đất nền/i);
  assert.match(card, /Thích golf/);
});
