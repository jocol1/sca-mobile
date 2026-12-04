import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { isEmptyNetworkNote, networkNoteForContact, networkNoteFromDraft, networkPersonKey, readNetworkNoteInput, splitMention } from "./networkNotes";

describe("network notes", () => {
  it("matches a person by name the same way as the power map", () => {
    assert.equal(networkPersonKey("  Luật sư  ĐÔNG "), "luật sư đông");
    assert.equal(networkPersonKey("Luật sư Đông"), networkPersonKey("luật sư đông"));
    assert.equal(networkPersonKey("Ông Lê Minh Tuấn (Chú ruột)"), networkPersonKey("Ông Lê Minh Tuấn"));
  });

  it("trims and clamps what is saved, and needs a name", () => {
    const input = readNetworkNoteInput({ personName: " Đông ", highlight: "  Chuyên môn  ", resources: "x".repeat(2000), note: 5, company: "  Đông & Cộng sự  ", phone: "0912" });
    assert.equal(input.personName, "Đông");
    assert.equal(input.highlight, "Chuyên môn");
    assert.equal(input.resources.length, 1000);
    assert.equal(input.note, "");
    assert.equal(input.company, "Đông & Cộng sự");
    assert.equal(input.phone, "0912");
    assert.throws(() => readNetworkNoteInput({ personName: "  " }));
    assert.equal(isEmptyNetworkNote({ highlight: "", resources: "", note: "", company: "", title: "", sector: "", phone: "" }), true);
    assert.equal(isEmptyNetworkNote({ highlight: "a", resources: "", note: "", company: "", title: "", sector: "", phone: "" }), false);
    assert.equal(isEmptyNetworkNote({ highlight: "", resources: "", note: "", company: "A", title: "", sector: "", phone: "" }), false);
  });

  it("fills network-note fields from an AI draft without wiping what was already saved", () => {
    const next = networkNoteFromDraft(
      "Chị Lan",
      [
        { key: "company", value: "TriLaw" },
        { key: "title", value: "Luật sư" },
        { key: "capability", value: "M&A" },
      ],
      { highlight: "Cũ", resources: "Mạng lưới", note: "", company: "", title: "", sector: "Pháp lý", phone: "" },
    );
    assert.equal(next.personName, "Chị Lan");
    assert.equal(next.company, "TriLaw");
    assert.equal(next.title, "Luật sư");
    assert.equal(next.sector, "Pháp lý");
    assert.equal(next.highlight, "M&A");
    assert.equal(next.resources, "Mạng lưới");
  });

  it("carries only the filled parts into the new contact's note", () => {
    const labels = { highlight: "Giá trị nổi bật", resources: "Nguồn lực", note: "Ghi chú" };
    assert.equal(networkNoteForContact({ highlight: "Pháp lý", resources: "", note: "Quen sếp A" }, labels), "Giá trị nổi bật: Pháp lý\nGhi chú: Quen sếp A");
    assert.equal(networkNoteForContact({ highlight: "", resources: "", note: "" }, labels), "");
  });
});

describe("splitMention", () => {
  it("takes the name before the first colon and keeps the rest as the note", () => {
    assert.deepEqual(splitMention("Lê Minh Tuấn (A Tuấn): Bí thư quận ủy Q7, nguyên Chủ tịch UBND"), {
      name: "Lê Minh Tuấn (A Tuấn)",
      detail: "Bí thư quận ủy Q7, nguyên Chủ tịch UBND",
    });
    assert.deepEqual(splitMention("Luật sư Đông giới thiệu Nguyễn Toàn Thắng: Giám đốc Sở Tài nguyên: lãnh đạo quận 7"), {
      name: "Luật sư Đông giới thiệu Nguyễn Toàn Thắng",
      detail: "Giám đốc Sở Tài nguyên: lãnh đạo quận 7",
    });
  });

  it("keeps a short text as the name, and cuts a long one without a colon at a word", () => {
    assert.deepEqual(splitMention("Vinh"), { name: "Vinh", detail: "" });
    const long = "Bà Lan là bạn học cũ của chị Hoa và hay đi cùng nhóm bạn kinh doanh bất động sản ở quận bảy";
    const { name, detail } = splitMention(long);
    assert.equal(detail, long);
    assert.ok(name.endsWith("…") && name.length <= 49 && !name.slice(0, -1).endsWith(" "));
  });
});
