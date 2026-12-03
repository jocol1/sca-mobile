import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { buildCounselAnswer, draftsToProposals, looksLikeCounselAsk, summarizeDossier } from "./chatAi.ts";
import type { ScaDossier } from "./types.ts";

function d(fields: { key: string; value: string }[]): ScaDossier {
  return {
    id: "1",
    displayName: "An",
    sourceText: "An",
    fields: fields.map((f) => ({ ...f, kind: "fact" as const, excerpt: f.value })),
    createdAt: "2026-10-21T00:00:00.000Z",
    archivedAt: null,
    stage: "smart",
  };
}

describe("chatAi", () => {
  it("detects counsel questions", () => {
    assert.equal(looksLikeCounselAsk("Chuẩn bị buổi gặp"), true);
    assert.equal(looksLikeCounselAsk("hello"), false);
  });

  it("builds counsel answer from fields", () => {
    const text = buildCounselAnswer(
      d([{ key: "counsel_ask", value: "Hỏi vốn?" }]),
      "nên hỏi gì",
    );
    assert.match(text, /Hỏi vốn/);
    assert.match(text, /An/);
  });

  it("maps drafts to proposals", () => {
    const proposals = draftsToProposals(d([]), [
      { id: "x", key: "phone", value: "0901", kind: "fact", excerpt: "0901" },
    ]);
    assert.equal(proposals.length, 1);
    assert.equal(proposals[0].field.key, "phone");
  });

  it("summarize includes name", () => {
    assert.match(summarizeDossier(d([{ key: "company", value: "Acme" }])), /An/);
  });
});
