import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { commHeadline, formatCommProfile, hasCommScores, parseCommProfile } from "./commProfile";

describe("communication profile (DISC + VAKAD)", () => {
  it("reads both score lines and keeps the rest as a note", () => {
    const profile = parseCommProfile("DISC: D 70 · I 30 · C 60 · S 20\nVAKAD: V 40 · A 30 · K 20 · AD 80\nThích nhắn Zalo ngắn");
    assert.deepEqual(profile.disc, { D: 70, I: 30, C: 60, S: 20 });
    assert.deepEqual(profile.vakad, { V: 40, A: 30, K: 20, AD: 80 });
    assert.equal(profile.note, "Thích nhắn Zalo ngắn");
    assert.equal(commHeadline(profile), "D · AD");
  });

  it("is lenient with how AI or people write it, and clamps scores", () => {
    const profile = parseCommProfile("disc - d=90, s: 140\nVakad: ad 55 a 10");
    assert.deepEqual(profile.disc, { D: 90, S: 100 });
    assert.deepEqual(profile.vakad, { AD: 55, A: 10 });
  });

  it("treats an old free-text value as a note only", () => {
    const profile = parseCommProfile("Nói thẳng, thích gặp trực tiếp");
    assert.equal(hasCommScores(profile), false);
    assert.equal(profile.note, "Nói thẳng, thích gặp trực tiếp");
  });

  it("writes back in a fixed order, only the scored letters, keeping a note being typed", () => {
    assert.equal(
      formatCommProfile({ disc: { S: 20, D: 70 }, vakad: { AD: 80 }, note: "Ít nói " }),
      "DISC: D 70 · S 20\nVAKAD: AD 80\nÍt nói ",
    );
    assert.equal(formatCommProfile({ disc: {}, vakad: {}, note: "  " }), "");
    const round = parseCommProfile(formatCommProfile({ disc: { I: 50 }, vakad: { V: 60 }, note: "Hay cười" }));
    assert.deepEqual(round, { disc: { I: 50 }, vakad: { V: 60 }, note: "Hay cười" });
  });
});
