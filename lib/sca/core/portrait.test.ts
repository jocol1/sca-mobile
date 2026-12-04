import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  applyPortraitGuess,
  EMPTY_PORTRAIT,
  figuresForRole,
  guessPortrait,
  portraitLine,
  portraitPinned,
  portraitSourceKey,
  readPortrait,
  roleLabel,
  traitLabel,
  writePortrait,
} from "./portrait";

describe("portrait (role + resemble)", () => {
  it("round-trips a self pick and pins it", () => {
    const stored = writePortrait({
      v: 1,
      role: "quan_su",
      labelSet: "history",
      customRole: "",
      figure: "gia_cat_luong",
      customFigure: "",
      trait: "",
      source: "self",
      pinned: true,
      photo: "",
    });
    const parsed = readPortrait(stored);
    assert.equal(parsed.role, "quan_su");
    assert.equal(parsed.figure, "gia_cat_luong");
    assert.equal(portraitLine(parsed), "Quân sư · Gia Cát Lượng");
    assert.equal(portraitPinned(parsed), true);
  });

  it("does not pin an unconfirmed AI guess", () => {
    const parsed = readPortrait(
      writePortrait({
        v: 1,
        role: "quan_su",
        labelSet: "history",
        customRole: "",
        figure: "gia_cat_luong",
        customFigure: "",
        trait: "",
        source: "ai",
        pinned: false,
        photo: "",
      }),
    );
    assert.equal(parsed.source, "ai");
    assert.equal(portraitPinned(parsed), false);
    assert.equal(portraitSourceKey(parsed), "portraitSrcAi");
  });

  it("labels self / confirmed, and AI guess never pins", () => {
    assert.equal(
      portraitSourceKey({ ...EMPTY_PORTRAIT, role: "quan_su", source: "self", pinned: true }),
      "portraitSrcSelf",
    );
    assert.equal(
      portraitSourceKey({ ...EMPTY_PORTRAIT, role: "quan_su", source: "confirmed", pinned: true }),
      "portraitSrcConfirmed",
    );
    const { portrait, matched } = applyPortraitGuess(EMPTY_PORTRAIT, "Giáo viên Vật lý");
    assert.equal(matched, true);
    assert.equal(portrait.source, "ai");
    assert.equal(portrait.pinned, false);
    assert.equal(portraitSourceKey(portrait), "portraitSrcAi");
  });

  it("keeps custom labels and ignores junk JSON", () => {
    assert.equal(readPortrait("Vị thế cũ").role, "");
    const custom = readPortrait(
      writePortrait({
        v: 1,
        role: "",
        labelSet: "history",
        customRole: "Người giữ cửa",
        figure: "",
        customFigure: "Bao Công",
        trait: "",
        source: "self",
        pinned: true,
        photo: "",
      }),
    );
    assert.equal(portraitLine(custom), "Người giữ cửa · Bao Công");
  });

  it("keeps a library photo id and drops junk", () => {
    const id = "11111111-1111-4111-8111-111111111111";
    assert.equal(readPortrait(writePortrait({ ...EMPTY_PORTRAIT, photo: id })).photo, id);
    assert.equal(readPortrait(writePortrait({ ...EMPTY_PORTRAIT, photo: "not-an-id" })).photo, "");
  });

  it("lists figures that fit a role, and guesses from a title", () => {
    assert.ok(figuresForRole("quan_su").some((item) => item.id === "gia_cat_luong"));
    assert.deepEqual(guessPortrait("Luật sư điều hành, cố vấn chiến lược"), { role: "quan_su", figure: "gia_cat_luong" });
    assert.deepEqual(guessPortrait("Giáo viên Vật lý"), { role: "hoc_gia", figure: "le_quy_don" });
    assert.equal(guessPortrait("Không có manh mối"), null);
  });

  it("falls back trait to the role hint", () => {
    assert.equal(
      traitLabel({
        v: 1,
        role: "quan_su",
        labelSet: "history",
        customRole: "",
        figure: "",
        customFigure: "",
        trait: "",
        source: "self",
        pinned: true,
        photo: "",
      }),
      "Nhìn xa, hoạch định",
    );
    assert.equal(
      traitLabel({
        v: 1,
        role: "quan_su",
        labelSet: "history",
        customRole: "",
        figure: "",
        customFigure: "",
        trait: "Tư duy chiến lược",
        source: "self",
        pinned: true,
        photo: "",
      }),
      "Tư duy chiến lược",
    );
  });

  it("shows the business label when that set is saved", () => {
    const stored = writePortrait({
      ...EMPTY_PORTRAIT,
      role: "quan_su",
      labelSet: "business",
      figure: "gia_cat_luong",
      pinned: true,
    });
    const parsed = readPortrait(stored);
    assert.equal(parsed.labelSet, "business");
    assert.equal(roleLabel(parsed), "Giám đốc chiến lược");
    assert.equal(readPortrait(writePortrait({ ...EMPTY_PORTRAIT, role: "quan_su" })).labelSet, "history");
  });
});
