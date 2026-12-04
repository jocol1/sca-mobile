import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { detectIntent } from "./intent";

describe("detectIntent", () => {
  it("treats names, places, companies and phones as quick search", () => {
    for (const text of ["Ai tên Dũng ở Đà Nẵng?", "dung da nang", "Ai làm ngân hàng?", "0901234567", "Sun Group"]) {
      assert.equal(detectIntent(text), "search", text);
    }
  });

  it("treats notes about a person as adding a contact", () => {
    assert.equal(detectIntent("Thêm anh Phú, TGĐ công ty ABC"), "add");
    assert.equal(detectIntent("Anh Phú TGĐ ABC sđt 0901 234 567 gặp hôm qua"), "add");
    assert.equal(detectIntent("Anh Phú\nTGĐ ABC, mảng đất công nghiệp"), "add");
    assert.equal(detectIntent("x".repeat(200)), "add");
  });

  it("treats needs and cooperation as opportunity", () => {
    for (const text of ["tôi muốn làm về thiết kế", "Ai có thể giới thiệu tôi với chủ đầu tư?", "cần đối tác thi công", "Có cơ hội nào ở Đà Nẵng không"]) {
      assert.equal(detectIntent(text), "opportunity", text);
    }
  });

  it("keeps follow-up questions in the opportunity conversation", () => {
    assert.equal(detectIntent("tại sao anh Phú lại phù hợp", "opportunity"), "opportunity");
    assert.equal(detectIntent("còn ai khác không?", "opportunity"), "opportunity");
    assert.equal(detectIntent("anh Phú", "opportunity"), "search");
  });
});
