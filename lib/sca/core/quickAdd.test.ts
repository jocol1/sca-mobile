import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  batchCounts,
  batchPlan,
  batchRowsToSave,
  blankQuickAdd,
  quickAddError,
  quickAddInSmart,
  quickAddInSource,
  quickAddToSmart,
  quickAddToSource,
  toggleQuickTarget,
} from "./quickAdd";

const filled = {
  ...blankQuickAdd(),
  fullName: "  Nguyễn  Văn Phú ",
  phone: "0901 234 567",
  company: "ABC",
  introducer: "Chị Lan",
  sectors: ["Bất động sản", "Đầu tư"],
  title: "TGĐ",
  email: "phu@abc.vn",
  note: "Gặp ở hội thảo",
};

describe("quick add contact", () => {
  it("needs an alias or a name (either is enough) and a valid email when given", () => {
    assert.equal(quickAddError(blankQuickAdd()), "Nhập bí danh hoặc họ tên.");
    assert.equal(quickAddError({ ...blankQuickAdd(), alias: "  " }), "Nhập bí danh hoặc họ tên.");
    assert.equal(quickAddError({ ...blankQuickAdd(), alias: "anh Hùng" }), null);
    assert.equal(quickAddError({ ...blankQuickAdd(), fullName: "Nguyễn Văn Hùng" }), null);
    assert.equal(quickAddError({ ...filled, email: "phu@" }), "Email chưa đúng.");
    assert.equal(quickAddError(filled), null);
  });

  it("saves an alias-only person: Sources under the alias, Smart with only the alias", () => {
    const aliasOnly = { ...blankQuickAdd(), alias: " anh  Hùng " };
    const row = quickAddToSource(aliasOnly);
    assert.equal(row.full_name, "anh Hùng");
    assert.equal(row.nickname, "anh Hùng");
    const { fields } = quickAddToSmart(aliasOnly);
    assert.deepEqual(fields.map((field) => [field.key, field.value]), [["alias", "anh Hùng"]]);
  });

  it("maps to a Sources contact, introducer kept in notes", () => {
    const row = quickAddToSource(filled);
    assert.equal(row.full_name, "Nguyễn Văn Phú");
    assert.deepEqual(row.sectors, ["Bất động sản", "Đầu tư"]);
    assert.equal(row.notes, "Người giới thiệu: Chị Lan\nGặp ở hội thảo");
    assert.equal(row.nickname, null);
  });

  it("maps to an SCA dossier with one fact per filled field", () => {
    const { fields, sourceText } = quickAddToSmart(filled);
    const value = (key: string) => fields.find((field) => field.key === key)?.value;
    assert.equal(value("full_name"), "Nguyễn Văn Phú");
    assert.equal(value("sector"), "Bất động sản, Đầu tư");
    assert.equal(value("introducer"), "Chị Lan");
    assert.equal(value("personal_note"), "Email: phu@abc.vn\nGặp ở hội thảo");
    assert.equal(value("alias"), undefined);
    assert.match(sourceText, /^Thêm nhanh\nfull_name: Nguyễn Văn Phú/);
  });
});

describe("batch add", () => {
  const row = (id: string, fullName: string, company: string, source: boolean, smart: boolean) => ({ id, fullName, company, source, smart });

  it("skips empty rows and reports missing names or targets by position", () => {
    assert.equal(batchRowsToSave([row("a", "", "", true, false)]).error, "Nhập ít nhất một người.");
    assert.equal(batchRowsToSave([row("a", "A", "", true, false), row("b", "", "Công ty Y", true, false)]).error, "Contact 2 chưa có họ tên.");
    assert.equal(batchRowsToSave([row("a", "A", "", false, false)]).error, "Contact 1 chưa chọn lưu vào đâu.");
    assert.deepEqual(batchRowsToSave([row("a", "A", "", true, false), row("b", "", "", true, true)]).rows.map((item) => item.id), ["a"]);
  });

  it("counts and plans: both → Source then promote, Smart-only → dossier", () => {
    const rows = [row("1", "Nguyễn Văn A", "Tập đoàn X", true, true), row("2", "Trần Văn B", "Công ty Y", true, false), row("3", "Lê Thị C", "", false, true)];
    assert.deepEqual(batchCounts(rows), { source: 2, smart: 2 });
    const plan = batchPlan(rows);
    assert.deepEqual(plan.toSource.map((item) => [item.id, item.promote]), [["1", true], ["2", false]]);
    assert.equal(plan.toSource[0].body.company, "Tập đoàn X");
    assert.deepEqual(plan.smartOnly.map((item) => item.id), ["3"]);
    assert.equal(plan.smartOnly[0].body.fields[0].value, "Lê Thị C");
  });
});

describe("toggleQuickTarget", () => {
  it("ticks both places and never leaves neither", () => {
    assert.equal(toggleQuickTarget("source", "smart"), "both");
    assert.equal(toggleQuickTarget("smart", "source"), "both");
    assert.equal(toggleQuickTarget("both", "smart"), "source");
    assert.equal(toggleQuickTarget("both", "source"), "smart");
    assert.equal(toggleQuickTarget("source", "source"), "source");
    assert.equal(toggleQuickTarget("smart", "smart"), "smart");
  });

  it("says where a target saves", () => {
    assert.deepEqual([quickAddInSource("both"), quickAddInSmart("both")], [true, true]);
    assert.deepEqual([quickAddInSource("source"), quickAddInSmart("source")], [true, false]);
  });
});
