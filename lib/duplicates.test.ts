import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { findDuplicatePairs } from "./duplicates.ts";
import type { ScaDossier } from "./types.ts";

function d(id: string, name: string, phone = "", email = ""): ScaDossier {
  const fields = [
    { key: "full_name", value: name, kind: "fact" as const, excerpt: name },
    phone ? { key: "phone", value: phone, kind: "fact" as const, excerpt: phone } : null,
    email ? { key: "email", value: email, kind: "fact" as const, excerpt: email } : null,
  ].filter(Boolean) as ScaDossier["fields"];
  return {
    id,
    displayName: name,
    sourceText: name,
    fields,
    createdAt: "2026-10-21T00:00:00.000Z",
    archivedAt: null,
    stage: "source",
  };
}

describe("findDuplicatePairs", () => {
  it("pairs by phone", () => {
    const pairs = findDuplicatePairs([d("1", "An", "0901234567"), d("2", "Anh An", "0901 234 567")]);
    assert.equal(pairs.length, 1);
    assert.ok(pairs[0].reasons.includes("phone"));
  });

  it("pairs by email", () => {
    const pairs = findDuplicatePairs([d("1", "A", "", "a@x.com"), d("2", "B", "", "A@x.com")]);
    assert.equal(pairs.length, 1);
    assert.ok(pairs[0].reasons.includes("email"));
  });
});
