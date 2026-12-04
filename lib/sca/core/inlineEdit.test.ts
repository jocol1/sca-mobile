import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { ScaSavedField } from "../types";
import { editCardFields, editFieldAt, editMentionedAt, inlineRows, mentionedRows } from "./inlineEdit";

const fact = (key: ScaSavedField["key"], value: string): ScaSavedField => ({ key, value, kind: "observation", excerpt: "trích" });

const FIELDS = [
  fact("full_name", "Nguyễn Văn Phú"),
  fact("company", "ABC"),
  fact("experience", "10 năm BĐS"),
  fact("interaction", "Ngày: 12/10/2023\nGặp A Phú"),
  fact("commitment", "Gửi hồ sơ"),
  fact("approver", "HĐQT"),
];

describe("inline edit", () => {
  it("lists every field of a tab, card and map keys excluded, history with a blank row to add", () => {
    const profile = inlineRows(FIELDS, "profile");
    assert.equal(profile.length, 0, "profile fields live on ProfileTab, not leftover rows");
    const history = inlineRows(FIELDS, "history");
    assert.equal(history.length, 0, "history rows live on HistoryBoard, not leftover fields");
    assert.ok(!inlineRows(FIELDS, "library").some((row) => row.key === "life_event"));
    assert.ok(!inlineRows(FIELDS, "relations").some((row) => row.key === "approver"));
    assert.ok(!inlineRows(FIELDS, "relations").some((row) => row.key === "mentioned" || row.key === "partner"));
  });

  it("lists mentioned people plus a blank row to add the next one", () => {
    const fields = [...FIELDS, fact("mentioned", "chị Lan — trợ lý"), fact("partner", "Công ty X")];
    assert.deepEqual(
      mentionedRows(fields).map((row) => row.value),
      ["chị Lan — trợ lý", "Công ty X", ""],
    );
    assert.equal(mentionedRows(FIELDS).length, 1);
    assert.equal(mentionedRows(FIELDS)[0]?.index, null);
  });

  it("splits a pasted list of mentioned people, and editing one does not drop the others", () => {
    const blob = "Nghiêm Xuân Hoà - Tham tán Công sứ; Phó Đại sứ\nNguyễn Ngọc Huy - Tùy viên Quốc phòng\nBùi Việt Khôi - Tham tán";
    const fields = [...FIELDS, fact("mentioned", blob)];
    assert.deepEqual(
      mentionedRows(fields)
        .map((row) => row.value)
        .filter(Boolean),
      ["Nghiêm Xuân Hoà - Tham tán Công sứ; Phó Đại sứ", "Nguyễn Ngọc Huy - Tùy viên Quốc phòng", "Bùi Việt Khôi - Tham tán"],
    );
    const dropped = editMentionedAt(fields, { index: FIELDS.length, value: "Nguyễn Ngọc Huy - Tùy viên Quốc phòng" }, "");
    assert.deepEqual(
      dropped.filter((field) => field.key === "mentioned").map((field) => field.value),
      ["Nghiêm Xuân Hoà - Tham tán Công sứ; Phó Đại sứ", "Bùi Việt Khôi - Tham tán"],
    );
    const added = editMentionedAt(FIELDS, { index: null, value: "" }, blob);
    assert.equal(added.filter((field) => field.key === "mentioned").length, 3);
  });

  it("replaces, removes when emptied, and adds blank keys", () => {
    const replaced = editFieldAt(FIELDS, { key: "experience", index: 2 }, "  12 năm ");
    assert.deepEqual(replaced[2], { key: "experience", value: "12 năm", kind: "fact", excerpt: "" });
    assert.equal(editFieldAt(FIELDS, { key: "experience", index: 2 }, " ").length, FIELDS.length - 1);
    const added = editFieldAt(FIELDS, { key: "achievement", index: null }, "Giải thưởng");
    assert.deepEqual(added.at(-1), { key: "achievement", value: "Giải thưởng", kind: "fact", excerpt: "" });
    assert.equal(editFieldAt(FIELDS, { key: "achievement", index: null }, "").length, FIELDS.length);
  });

  it("edits the identity card keys together", () => {
    const next = editCardFields(FIELDS, { full_name: "Nguyễn Văn Phú", alias: "A Phú", company: "" });
    assert.equal(next.find((field) => field.key === "alias")?.value, "A Phú");
    assert.equal(next.some((field) => field.key === "company"), false);
  });
});
