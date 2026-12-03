import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { mergeDraftIntoFields } from "./mergeFields.ts";

describe("mergeDraftIntoFields", () => {
  it("overwrites same key and keeps others", () => {
    const existing = [
      { key: "full_name", value: "An", kind: "fact" as const, excerpt: "An" },
      { key: "phone", value: "0901", kind: "fact" as const, excerpt: "0901" },
    ];
    const draft = [
      { key: "phone", value: "0901999999", kind: "fact" as const, excerpt: "0901999999" },
      { key: "counsel_ask", value: "Hỏi vốn?", kind: "insight" as const, excerpt: "Hỏi vốn?" },
    ];
    const merged = mergeDraftIntoFields(existing, draft);
    assert.equal(merged.find((f) => f.key === "full_name")?.value, "An");
    assert.equal(merged.find((f) => f.key === "phone")?.value, "0901999999");
    assert.equal(merged.find((f) => f.key === "counsel_ask")?.value, "Hỏi vốn?");
  });
});
