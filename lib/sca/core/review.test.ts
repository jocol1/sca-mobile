import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { SCA_QUIET_KEYS } from "../constants";
import { SCA_FIELD_KEYS, type ScaDraftField } from "../types";
import { parseDraft } from "./parseDraft";
import {
  blankEventField,
  blankHistoryField,
  blankManualFields,
  displayNameFromFields,
  isRicherRealName,
  mergeExtracted,
  fieldsFromSaved,
  fieldsToSave,
  groupReviewTabs,
  readHistoryEntry,
  toReviewFields,
  writeHistoryEntry,
} from "./review";

const RAW = {
  fields: [
    { key: "full_name", value: "Ông A", kind: "fact", excerpt: "ông A" },
    { key: "approver", value: "HĐQT", kind: "fact", excerpt: "HĐQT" },
    { key: "introducer", value: "Ông B", kind: "fact", excerpt: "Ông B" },
    { key: "above", value: "Có người cao hơn", kind: "hypothesis", excerpt: "" },
    { key: "commitment", value: "Gửi hồ sơ", kind: "fact", excerpt: "gửi hồ sơ" },
  ],
};

describe("review", () => {
  it("leaves hypotheses unchecked and groups only tabs that have fields", () => {
    const review = toReviewFields(parseDraft(RAW));
    const hypothesis = review.find((field) => field.key === "above");
    assert.equal(hypothesis?.kept, false);
    assert.equal(review.find((field) => field.key === "full_name")?.kept, true);
    assert.deepEqual(
      groupReviewTabs(review).map((tab) => tab.id),
      ["profile", "relations", "history"],
    );
  });

  it("saves only kept, non-empty fields and names the dossier from the person", () => {
    const review = toReviewFields(parseDraft(RAW)).map((field) =>
      field.key === "interaction" ? { ...field, kept: false, value: "  " } : field,
    );
    const saved = fieldsToSave(review);
    assert.deepEqual(
      saved.map((field) => field.key),
      ["full_name", "approver", "introducer"],
    );
    assert.equal(displayNameFromFields(saved, "Hôm nay tôi gặp ông A"), "Ông A");
  });

  it("opens every tab with an empty fact for manual entry", () => {
    const fields = blankManualFields();
    assert.equal(fields.length, SCA_FIELD_KEYS.length - 6 - SCA_QUIET_KEYS.size); // all but legacy "above", retired keys, quiet criteria, and life_event (library board)
    assert.equal(fields.every((field) => field.kept && field.kind === "fact" && field.value === ""), true);
    assert.deepEqual(
      groupReviewTabs(fields).map((tab) => tab.id),
      // Tab 7 AI Quân Sư has no inputs; AI writes it.
      ["profile", "personality", "motive", "relations", "history", "strategy"],
    );
  });

  it("keeps a history date on its own line and a note under it", () => {
    const stored = writeHistoryEntry("20/10/2026", "Gặp ông A, hứa gửi hồ sơ");
    assert.equal(stored, "Ngày: 20/10/2026\nGặp ông A, hứa gửi hồ sơ");
    assert.deepEqual(readHistoryEntry(stored), { when: "20/10/2026", note: "Gặp ông A, hứa gửi hồ sơ" });
    assert.deepEqual(readHistoryEntry("Chỉ có nội dung"), { when: "", note: "Chỉ có nội dung" });
    assert.equal(blankHistoryField("manual-interaction-2").key, "interaction");
    assert.equal(blankEventField("manual-life_event-1", "Ngày: 23/05/2021\nPhó TGĐ").key, "life_event");
  });

  it("falls back to the first line when the name was dropped", () => {
    assert.equal(displayNameFromFields([], "  Gặp nhanh\nchi tiết"), "Gặp nhanh");
  });

  it("uses the alias when the legal name is missing", () => {
    assert.equal(
      displayNameFromFields([{ key: "alias", value: "A Phú", kind: "fact", excerpt: "" }], "Gặp nhanh"),
      "A Phú",
    );
  });

  it("reopens a saved dossier with extra history rows for editing", () => {
    const fields = fieldsFromSaved([
      { key: "alias", value: "A Phú", kind: "fact", excerpt: "" },
      { key: "interaction", value: "Ngày: 20/10/2026\nGặp lần 1", kind: "fact", excerpt: "" },
      { key: "interaction", value: "Ngày: 21/10/2026\nGặp lần 2", kind: "fact", excerpt: "" },
    ]);
    assert.equal(fields.find((field) => field.key === "alias")?.value, "A Phú");
    assert.deepEqual(
      fields.filter((field) => field.key === "interaction").map((field) => field.value),
      ["Ngày: 20/10/2026\nGặp lần 1", "Ngày: 21/10/2026\nGặp lần 2"],
    );
  });

  it("reopens every mentioned person as its own row", () => {
    const fields = fieldsFromSaved([
      { key: "mentioned", value: "chị Lan — trợ lý", kind: "fact", excerpt: "" },
      { key: "mentioned", value: "anh Minh — kế toán", kind: "fact", excerpt: "" },
    ]);
    assert.deepEqual(
      fields.filter((field) => field.key === "mentioned").map((field) => field.value),
      ["chị Lan — trợ lý", "anh Minh — kế toán"],
    );
  });

  it("opens an eight-slot power map on an AI review", () => {
    const review = toReviewFields(parseDraft({ fields: [{ key: "approver", value: "HĐQT", kind: "fact" }] }));
    assert.deepEqual(
      review
        .filter((field) =>
          ["approver", "respected", "advisor", "aligned", "introducer", "rival", "trusted", "influences"].includes(field.key),
        )
        .map((field) => field.key),
      ["approver", "respected", "advisor", "aligned", "introducer", "rival", "trusted", "influences"],
    );
  });

  it("always keeps alias then name on an AI review, even if the model omitted them", () => {
    const review = toReviewFields(parseDraft({ fields: [{ key: "approver", value: "HĐQT", kind: "fact" }] }));
    assert.deepEqual(
      review.filter((field) => field.key === "alias" || field.key === "full_name").map((field) => field.key),
      ["alias", "full_name"],
    );
    assert.equal(review.find((field) => field.key === "alias")?.kept, true);
    assert.equal(review.find((field) => field.key === "full_name")?.value, "");
    assert.deepEqual(
      groupReviewTabs(review).map((tab) => tab.id),
      ["profile", "relations"],
    );
  });

  it("prefers the alias when both identity fields are filled", () => {
    assert.equal(
      displayNameFromFields(
        [
          { key: "full_name", value: "Nguyễn Văn A", kind: "fact", excerpt: "" },
          { key: "alias", value: "A Phú", kind: "fact", excerpt: "" },
        ],
        "Gặp nhanh",
      ),
      "A Phú",
    );
  });
});

describe("mergeExtracted", () => {
  const limits = { maxFields: 56, maxValue: 500 };
  const draft = (key: ScaDraftField["key"], value: string): ScaDraftField => ({ id: `d-${key}`, key, value, kind: "fact", excerpt: "" });

  it("fills blanks, appends text, never overwrites identity", () => {
    const form = blankManualFields().map((field) =>
      field.key === "full_name" ? { ...field, value: "Ông A" } : field.key === "motive" ? { ...field, value: "Tiền" } : field,
    );
    const { fields, added } = mergeExtracted(
      form,
      [draft("full_name", "Ông B"), draft("company", "ABC"), draft("motive", "Danh tiếng"), draft("approver", "HĐQT")],
      limits,
    );
    const value = (key: string) => fields.find((field) => field.key === key)?.value;
    assert.equal(value("full_name"), "Ông A");
    assert.equal(value("company"), "ABC");
    assert.equal(value("motive"), "Tiền\nDanh tiếng");
    assert.equal(value("approver"), "HĐQT");
    assert.equal(added, 3);
    assert.equal(form.find((field) => field.key === "company")?.value, "", "input not mutated");
  });

  it("promotes a fuller real name and moves the old name into an empty alias", () => {
    assert.equal(isRicherRealName("Thầy Cần", "Lý Thanh Cần"), true);
    assert.equal(isRicherRealName("Nguyễn Văn A", "Nguyễn Văn B"), false);
    const form = blankManualFields().map((field) => (field.key === "full_name" ? { ...field, value: "Thầy Cần" } : field));
    const { fields, added } = mergeExtracted(form, [draft("full_name", "Lý Thanh Cần"), draft("hometown", "Quảng Ngãi")], limits);
    const value = (key: string) => fields.find((field) => field.key === key)?.value;
    assert.equal(value("full_name"), "Lý Thanh Cần");
    assert.equal(value("alias"), "Thầy Cần");
    assert.equal(value("hometown"), "Quảng Ngãi");
    assert.equal(added, 2);
  });

  it("writes a confirmed real name over an existing one without parking it in alias", () => {
    const form = blankManualFields().map((field) => (field.key === "full_name" ? { ...field, value: "Nguyễn Văn A" } : field));
    const skipped = mergeExtracted(form, [draft("full_name", "Nguyễn Văn Tùng")], limits);
    assert.equal(skipped.fields.find((field) => field.key === "full_name")?.value, "Nguyễn Văn A");
    const written = mergeExtracted(form, [draft("full_name", "Nguyễn Văn Tùng")], { ...limits, overwriteLocked: true });
    assert.equal(written.fields.find((field) => field.key === "full_name")?.value, "Nguyễn Văn Tùng");
    assert.equal(written.fields.find((field) => field.key === "alias")?.value, "");
    assert.equal(written.added, 1);
  });

  it("keeps an existing alias when promoting the real name", () => {
    const form = blankManualFields().map((field) =>
      field.key === "full_name" ? { ...field, value: "Cần" } : field.key === "alias" ? { ...field, value: "thầy Cần" } : field,
    );
    const { fields } = mergeExtracted(form, [draft("full_name", "Lý Thanh Cần")], limits);
    assert.equal(fields.find((field) => field.key === "full_name")?.value, "Lý Thanh Cần");
    assert.equal(fields.find((field) => field.key === "alias")?.value, "thầy Cần");
  });

  it("adds rows for repeatable keys, skips duplicates, respects the field cap", () => {
    const form = blankManualFields();
    const first = mergeExtracted(form, [draft("interaction", "Gặp 1"), draft("interaction", "Gặp 2"), draft("interaction", "gặp 1")], limits);
    assert.deepEqual(first.fields.filter((field) => field.key === "interaction").map((field) => field.value), ["Gặp 1", "Gặp 2"]);
    const events = mergeExtracted(form, [draft("life_event", "Ngày: 23/05/2021\nPhó TGĐ"), draft("life_event", "Ngày: 12/03/2024\nHội nghị")], limits);
    assert.deepEqual(
      events.fields.filter((field) => field.key === "life_event").map((field) => field.value),
      ["Ngày: 23/05/2021\nPhó TGĐ", "Ngày: 12/03/2024\nHội nghị"],
    );
    const capped = mergeExtracted(first.fields, [draft("interaction", "Gặp 3")], { ...limits, maxFields: first.fields.length });
    assert.equal(capped.added, 0);
  });

  it("splits a mentioned list into one row per person", () => {
    const { fields } = mergeExtracted(
      blankManualFields(),
      [draft("mentioned", "Nghiêm Xuân Hoà - Tham tán\nNguyễn Ngọc Huy - Tùy viên")],
      limits,
    );
    assert.deepEqual(
      fields.filter((field) => field.key === "mentioned").map((field) => field.value),
      ["Nghiêm Xuân Hoà - Tham tán", "Nguyễn Ngọc Huy - Tùy viên"],
    );
  });
});
