import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { edgesForPerson, findDossierByName, powerNodes } from "./powerMap.ts";
import type { ScaDossier } from "./types.ts";

function d(id: string, name: string, fields: { key: string; value: string }[] = []): ScaDossier {
  return {
    id,
    displayName: name,
    sourceText: name,
    fields: fields.map((f) => ({ ...f, kind: "fact" as const, excerpt: f.value })),
    createdAt: "2026-10-21T00:00:00.000Z",
    archivedAt: null,
    stage: "smart",
  };
}

describe("powerMap", () => {
  it("links relation name to another Smart dossier", () => {
    const an = d("1", "Nguyễn An", [{ key: "approver", value: "Ông Khánh — CEO" }]);
    const khanh = d("2", "Ông Khánh");
    const edges = edgesForPerson(an, [an, khanh]);
    assert.equal(edges.length, 1);
    assert.equal(edges[0].targetId, "2");
    assert.equal(edges[0].roleNote, "CEO");
  });

  it("ranks nodes by edge count", () => {
    const nodes = powerNodes([
      d("1", "A", [{ key: "trusted", value: "B" }]),
      d("2", "B", [
        { key: "trusted", value: "A" },
        { key: "approver", value: "C" },
      ]),
    ]);
    assert.equal(nodes[0].id, "2");
    assert.equal(nodes[0].edgeCount, 2);
  });

  it("findDossierByName is accent-insensitive", () => {
    const hit = findDossierByName([d("1", "Nguyễn An")], "nguyen an");
    assert.equal(hit?.id, "1");
  });
});
