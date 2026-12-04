import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { parseCommProfile, parseDated, parseNameRole } from "./parse";
import { MOTIVE_LEVELS, parseMotiveNeeds } from "./sca/core/motiveNeeds";

describe("parse helpers", () => {
  it("reads DISC and VAKAD scores", () => {
    const profile = parseCommProfile("DISC: D 75 · I 25 · C 55 · S 20\nVAKAD: V 35 · A 25 · K 20 · AD 80\nThích số.");
    assert.equal(profile.disc.D, 75);
    assert.equal(profile.vakad.AD, 80);
    assert.equal(profile.note, "Thích số.");
  });

  it("splits dated notes and name — role", () => {
    assert.deepEqual(parseDated("Ngày: 04/03/2025\nGặp tại văn phòng"), { when: "04/03/2025", body: "Gặp tại văn phòng" });
    assert.deepEqual(parseNameRole("Ông Khánh — chủ tịch ABC"), { name: "Ông Khánh", role: "chủ tịch ABC" });
  });

  it("lights esteem for Thành tựu / Địa vị", () => {
    const parsed = parseMotiveNeeds("Thành tựu, Địa vị, Quyền lực");
    const hits = new Set(
      MOTIVE_LEVELS.filter((level) => level.tags.some((id) => parsed.tags.includes(id))).map((level) => level.id),
    );
    assert.equal(hits.has("esteem"), true);
    assert.equal(hits.has("safety"), false);
  });
});
