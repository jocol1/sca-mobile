import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { earliestMeet, futureViDate, inferHistoryKind, nextOccasionDate, parseLooseViDate, readHistoryRecord, weekdayOf, writeHistoryRecord } from "./historyKind";

describe("inferHistoryKind", () => {
  it("reads common Vietnamese cues", () => {
    assert.equal(inferHistoryKind("Gặp ở văn phòng"), "meet");
    assert.equal(inferHistoryKind("Cuộc gọi cập nhật tiến độ"), "call");
    assert.equal(inferHistoryKind("Đã gửi email giới thiệu"), "email");
    assert.equal(inferHistoryKind("Nhắn Zalo hẹn gặp"), "message");
    assert.equal(inferHistoryKind("Ghi chú nhanh"), "other");
  });
});

describe("readHistoryRecord", () => {
  it("keeps older date+note rows", () => {
    const row = readHistoryRecord("Ngày: 20/10/2026\nGặp lần 1");
    assert.equal(row.when, "20/10/2026");
    assert.equal(row.kind, "meet");
    assert.equal(row.title, "Gặp lần 1");
  });

  it("round-trips a typed row", () => {
    const stored = writeHistoryRecord({
      when: "15/10/2026",
      kind: "call",
      title: "Cuộc gọi cập nhật tiến độ",
      body: "Nói về tài liệu Q4",
    });
    assert.equal(stored, "Ngày: 15/10/2026\nLoại: call\nCuộc gọi cập nhật tiến độ\nNói về tài liệu Q4");
    assert.deepEqual(readHistoryRecord(stored), {
      when: "15/10/2026",
      kind: "call",
      title: "Cuộc gọi cập nhật tiến độ",
      body: "Nói về tài liệu Q4",
    });
  });
});

describe("earliestMeet", () => {
  it("picks the oldest dated meet", () => {
    const first = earliestMeet([
      writeHistoryRecord({ when: "12/03/2025", kind: "call", title: "Gọi lại", body: "" }),
      writeHistoryRecord({ when: "15/03/2024", kind: "meet", title: "Buổi gặp gỡ đối tác đầu tư", body: "" }),
      writeHistoryRecord({ when: "01/11/2024", kind: "meet", title: "Gặp lần 2", body: "" }),
    ]);
    assert.equal(first?.title, "Buổi gặp gỡ đối tác đầu tư");
    assert.equal(first?.when, "15/03/2024");
  });
});

describe("parseLooseViDate", () => {
  it("reads slash dates and '20 tháng 10'", () => {
    const now = new Date(2026, 9, 1);
    assert.equal(parseLooseViDate("20/10/2026", now), "20/10/2026");
    assert.equal(parseLooseViDate("hẹn lúc về thăm trường 20 tháng 10", now), "20/10/2026");
    assert.equal(parseLooseViDate("gặp 5/3", now), "05/03/2026");
    assert.equal(parseLooseViDate("không có ngày", now), "");
  });
});

describe("futureViDate", () => {
  it("rolls a past holiday to the next year, keeps today and empty", () => {
    const now = new Date("2026-11-04T03:00:00Z");
    assert.equal(futureViDate("08/03/2025", now), "08/03/2027");
    assert.equal(futureViDate("20/10/2026", now), "20/10/2027");
    assert.equal(futureViDate("10/11/2026", now), "10/11/2026");
    assert.equal(futureViDate("04/11/2026", now), "04/11/2026");
    assert.equal(futureViDate("", now), "");
  });
});

describe("nextOccasionDate", () => {
  const now = new Date("2026-11-04T03:00:00Z");

  it("keeps a future day and picks the next occasion when the day has passed", () => {
    assert.equal(nextOccasionDate("Gửi hồ sơ", "10/11/2026", now), "10/11/2026");
    assert.equal(nextOccasionDate("Hẹn cafe", "20/10/2026", now), "20/10/2027");
    assert.equal(
      nextOccasionDate("Gửi lời chúc mừng nhân dịp lễ/sinh nhật (08/03)", "08/03/2025", now),
      "08/03/2027",
    );
    assert.equal(nextOccasionDate("Chúc mừng ngày nhà giáo", "", now), "20/11/2026");
    assert.equal(nextOccasionDate("Chúc sinh nhật", "", now, "15/12/1990"), "15/12/2026");
    assert.equal(nextOccasionDate("Nhân dịp lễ", "", now), "20/11/2026");
    assert.equal(nextOccasionDate("Tham vấn pháp lý", "15/09/2026", now), "20/11/2026");
    assert.equal(nextOccasionDate("Gửi hồ sơ", "", now), "");
  });
});

describe("weekdayOf", () => {
  it("names Tuesday 20/10/2026", () => {
    assert.equal(weekdayOf("20/10/2026"), "Thứ Ba");
    assert.equal(weekdayOf("abc"), "");
  });
});
