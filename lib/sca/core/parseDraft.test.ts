import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { parseDraft } from "./parseDraft";

const SAMPLE = {
  fields: [
    { key: "full_name", value: "Ông A", kind: "fact", excerpt: "gặp ông A" },
    { key: "sector", value: "Bất động sản công nghiệp", kind: "fact", excerpt: "bất động sản công nghiệp" },
    { key: "introducer", value: "Ông B", kind: "fact", excerpt: "Ông B là người giới thiệu" },
    { key: "approver", value: "HĐQT", kind: "fact", excerpt: "HĐQT thông qua" },
    { key: "opportunity", value: "Đầu tư bất động sản công nghiệp", kind: "observation", excerpt: "muốn mở rộng đầu tư" },
    { key: "commitment", value: "Gửi hồ sơ", kind: "fact", excerpt: "tôi gửi hồ sơ" },
    { key: "deadline", value: "Hai tuần nữa", kind: "fact", excerpt: "Hai tuần nữa" },
    { key: "guess", value: "bịa", kind: "fact", excerpt: "không có" },
    { key: "phone", value: "   ", kind: "fact", excerpt: "" },
    { key: "full_name", value: "Ông A", kind: "fact", excerpt: "trùng" },
  ],
};

describe("parseDraft", () => {
  it("keeps known fields and drops unknown, blank, and duplicate values", () => {
    const fields = parseDraft(SAMPLE);
    assert.deepEqual(
      fields.map((field) => field.key),
      ["full_name", "sector", "introducer", "approver", "opportunity", "interaction", "interaction"], // promises and deadlines become history entries,
    );
    assert.equal(fields[0]?.id, "field-1");
    assert.equal(fields[4]?.kind, "observation");
  });

  it("reads JSON wrapped in a markdown fence", () => {
    const fields = parseDraft("```json\n{\"fields\":[{\"key\":\"ten\",\"value\":\"Trần C\",\"kind\":\"fact\"}]}\n```");
    assert.equal(fields.length, 1);
    assert.equal(fields[0]?.key, "full_name");
    assert.equal(fields[0]?.value, "Trần C");
  });

  it("reads a Vietnamese alias key as bí danh", () => {
    const fields = parseDraft({ fields: [{ key: "bi_danh", value: "A Phú", kind: "fact" }] });
    assert.equal(fields[0]?.key, "alias");
    assert.equal(fields[0]?.value, "A Phú");
  });

  it("reads biệt danh as alias", () => {
    const fields = parseDraft({ fields: [{ key: "biet_danh", value: "A Phú", kind: "fact" }] });
    assert.equal(fields[0]?.key, "alias");
  });

  it("reads power-map aliases", () => {
    const fields = parseDraft({
      fields: [
        { key: "quyet_dinh", value: "HĐQT", kind: "fact" },
        { key: "tin_cay", value: "Ông B", kind: "fact" },
        { key: "canh_tranh", value: "Ông C", kind: "fact" },
      ],
    });
    assert.deepEqual(
      fields.map((field) => field.key),
      ["approver", "trusted", "rival"],
    );
  });

  it("moves partner and link into mentioned", () => {
    const fields = parseDraft({
      fields: [
        { key: "partner", value: "Công ty X", kind: "fact" },
        { key: "doi_tac", value: "Ông Y", kind: "fact" },
        { key: "link", value: "chị Lan", kind: "fact" },
      ],
    });
    assert.deepEqual(
      fields.map((field) => [field.key, field.value]),
      [
        ["mentioned", "Công ty X"],
        ["mentioned", "Ông Y"],
        ["mentioned", "chị Lan"],
      ],
    );
  });

  it("splits a mentioned list into one field per person", () => {
    const fields = parseDraft({
      fields: [
        {
          key: "mentioned",
          value: "Nghiêm Xuân Hoà - Tham tán Công sứ; Phó Đại sứ\nNguyễn Ngọc Huy - Tùy viên Quốc phòng\nBùi Việt Khôi - Tham tán",
          kind: "fact",
        },
      ],
    });
    assert.deepEqual(
      fields.map((field) => field.value),
      ["Nghiêm Xuân Hoà - Tham tán Công sứ; Phó Đại sứ", "Nguyễn Ngọc Huy - Tùy viên Quốc phòng", "Bùi Việt Khôi - Tham tán"],
    );
  });

  it("keeps dated life events as separate rows", () => {
    const fields = parseDraft({
      fields: [
        { key: "life_event", value: "Ngày: 23/05/2021\nĐược bổ nhiệm Phó TGĐ", kind: "fact" },
        { key: "life_event", value: "Ngày: 12/03/2024\nPhát biểu hội nghị pháp chế", kind: "fact" },
      ],
    });
    assert.deepEqual(
      fields.map((field) => [field.key, field.value]),
      [
        ["life_event", "Ngày: 23/05/2021\nĐược bổ nhiệm Phó TGĐ"],
        ["life_event", "Ngày: 12/03/2024\nPhát biểu hội nghị pháp chế"],
      ],
    );
  });

  it("treats a missing kind as a hypothesis", () => {
    const fields = parseDraft({ fields: [{ key: "above", value: "Chủ tịch" }] });
    assert.equal(fields[0]?.kind, "hypothesis");
  });

  it("returns nothing for prose", () => {
    assert.deepEqual(parseDraft("không phải json"), []);
  });

  it("keeps the finished fields of a reply cut off by the token limit", () => {
    const cut =
      '{"fields":[{"key":"alias","value":"anh Hùng","kind":"fact","excerpt":"anh Hùng {GĐ}"},' +
      '{"key":"decision_style","value":"Cần số liệu","kind":"hypothesis","excerpt":"hay hỏi số liệu"},' +
      '{"key":"motive","value":"Lo tiến độ ph';
    assert.deepEqual(
      parseDraft(cut).map((field) => [field.key, field.value, field.excerpt]),
      [
        ["alias", "anh Hùng", "anh Hùng {GĐ}"],
        ["decision_style", "Cần số liệu", "hay hỏi số liệu"],
      ],
    );
  });
});
