import assert from "node:assert/strict";
import { test } from "node:test";
import type { ScaDossier } from "../types";
import { compactDossierCard, parseOpportunityAnswer, parseOpportunityInput, SCA_OPPORTUNITY_TURNS_MAX } from "./opportunity";

function person(id: string, name: string, extra: ScaDossier["fields"] = []): ScaDossier {
  return {
    id,
    displayName: name,
    sourceText: name,
    createdAt: "2026-10-21T00:00:00.000Z",
    fields: [{ key: "full_name", value: name, kind: "fact", excerpt: "" }, ...extra],
  };
}

test("opportunity card carries what the person does", () => {
  const card = compactDossierCard(
    person("1", "A Phú", [
      { key: "title", value: "TGĐ", kind: "fact", excerpt: "" },
      { key: "sector", value: "đất  công\nnghiệp", kind: "fact", excerpt: "" },
      { key: "phone", value: "0901", kind: "fact", excerpt: "" },
    ]),
  );
  assert.match(card, /^id: 1 \| name: A Phú/);
  assert.match(card, /sector: đất công nghiệp/);
  assert.doesNotMatch(card, /0901/);
});

test("opportunity answer keeps reply, real people once, and their reasons", () => {
  const raw = '```json\n{"reply":"Chưa thấy ai làm thiết kế.","picks":[{"id":"2","reason":"KTS"},{"id":"nope"},{"id":"2","reason":"lặp"}]}\n```';
  assert.deepEqual(parseOpportunityAnswer(raw, new Set(["1", "2"])), {
    reply: "Chưa thấy ai làm thiết kế.",
    picks: [{ id: "2", reason: "KTS" }],
  });
  assert.deepEqual(parseOpportunityAnswer("không phải json", new Set(["1"])), { reply: "", picks: [] });
});

test("opportunity input needs a question and keeps recent valid turns", () => {
  assert.throws(() => parseOpportunityInput({ query: " " }), /Nhập việc/);
  const history = Array.from({ length: 9 }, (_, index) => ({ role: index % 2 ? "assistant" : "user", content: `t${index}` }));
  const input = parseOpportunityInput({ query: "tại sao?", history: [...history, { role: "system", content: "x" }] });
  assert.equal(input.history.length, SCA_OPPORTUNITY_TURNS_MAX);
  assert.equal(input.history.at(-1)?.content, "t8");
});
