import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { rankInfluence, roleCounts } from "./influenceGraph";
import type { ScaDossier, ScaSavedField } from "../types";

function field(key: string, value: string): ScaSavedField {
  return { key, value, kind: "fact", excerpt: "" } as ScaSavedField;
}

function dossier(id: string, name: string, fields: ScaSavedField[]): ScaDossier {
  return { id, displayName: name, sourceText: "", fields, createdAt: "2026-10-01T00:00:00Z" };
}

const dossiers = [
  dossier("d1", "Trần Minh", [field("approver", "Lê Hoa\nPhạm Quân"), field("rival", "Võ Long")]),
  dossier("d2", "Nguyễn An", [field("approver", "Lê Hoa"), field("advisor", "Trần Minh")]),
  dossier("d3", "Lê Hoa", [field("influences", "Đặng Vy; Bùi Khoa")]),
];

describe("rankInfluence", () => {
  it("counts each distinct person acted on and keeps conflict out of influence", () => {
    const ranks = rankInfluence(dossiers);
    const hoa = ranks.find((r) => r.name === "Lê Hoa");
    assert.ok(hoa);
    // decides for Minh and An, and influences Vy and Khoa
    assert.equal(hoa.reach, 4);
    assert.equal(hoa.decides, 2);
    assert.equal(hoa.dossierId, "d3");
    assert.equal(ranks[0]?.name, "Lê Hoa");
    assert.equal(
      ranks.some((r) => r.name === "Võ Long"),
      false,
    );
  });

  it("links names written differently to the same dossier", () => {
    const ranks = rankInfluence([...dossiers, dossier("d4", "Hà Phương", [field("trusted", "  trần   minh ")])]);
    const minh = ranks.find((r) => r.dossierId === "d1");
    assert.equal(minh?.reach, 2);
  });

  it("returns nothing for maps with no roles filled", () => {
    assert.deepEqual(rankInfluence([dossier("x", "Một Người", [])]), []);
  });
});

describe("roleCounts", () => {
  it("counts names per role", () => {
    const counts = roleCounts(dossiers[0]!);
    assert.equal(counts.approver, 2);
    assert.equal(counts.rival, 1);
    assert.equal(counts.trusted, 0);
  });
});
