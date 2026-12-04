import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  milestoneDateParts,
  parseRelationComment,
  parseRelationTimeline,
  previousRelationStatus,
  readRelationTimeline,
  relationChartPoints,
  relationTrendUserMessage,
  sortRelationTimeline,
  trendItemsFromContacts,
  writeRelationTimeline,
} from "./relationTimeline";

describe("relation timeline", () => {
  const text = [
    "#ai|Quan hệ nhìn chung đang tốt lên.",
    "~2026-05|close|working|recover|Kết nối lại và tiếp tục trao đổi.",
    "~2025-10|social|working|down|Có bất đồng | về phương án",
    "~2021-05-23|social|none|up|Trao đổi thường xuyên.",
    "~2020-01|new|none|start|Được giới thiệu.",
    "Ông ấy dần cởi mở hơn (ghi chú cũ)",
  ].join("\n");

  it("reads milestones and the AI comment, keeping an older paragraph as a note-only entry", () => {
    const { items, comment } = readRelationTimeline(text);
    assert.equal(comment, "Quan hệ nhìn chung đang tốt lên.");
    assert.equal(items.length, 5);
    assert.deepEqual(items[0], { date: "2026-05", relation: "close", coop: "working", trend: "recover", note: "Kết nối lại và tiếp tục trao đổi." });
    assert.equal(items[1]!.note, "Có bất đồng | về phương án", "a pipe inside the note survives");
    assert.deepEqual(items[4], { date: "", relation: "", coop: "", trend: "", note: "Ông ấy dần cởi mở hơn (ghi chú cũ)" });
  });

  it("writes back what it read", () => {
    const { items, comment } = readRelationTimeline(text);
    assert.equal(writeRelationTimeline(items, comment), text);
    assert.ok(!writeRelationTimeline(items).includes("#ai|"), "no comment, no line");
  });

  it("ignores unknown words and bad dates instead of failing", () => {
    const [item] = parseRelationTimeline("~2026-13-40|best-friends|maybe|sideways|ghi chú");
    assert.deepEqual(item, { date: "", relation: "", coop: "", trend: "", note: "ghi chú" });
  });

  it("puts the newest first and undated notes last; the chart reads oldest first", () => {
    const items = parseRelationTimeline(text);
    assert.deepEqual(sortRelationTimeline(items).map((item) => item.date), ["2026-05", "2025-10", "2021-05-23", "2020-01", ""]);
    assert.deepEqual(relationChartPoints(items).map((point) => [point.date, point.level]), [["2020-01", 1], ["2021-05-23", 2], ["2025-10", 2], ["2026-05", 3]]);
    assert.equal(relationChartPoints(parseRelationTimeline("~2024-01|broken|||")).at(0)?.level, 0, "Gián đoạn is the lowest");
  });

  it("reuses the newest milestone's status for the next one", () => {
    assert.deepEqual(previousRelationStatus(parseRelationTimeline(text)), { relation: "close", coop: "working", trend: "recover" });
    assert.deepEqual(previousRelationStatus([]), { relation: "", coop: "", trend: "" });
  });

  it("labels a month and a day differently", () => {
    assert.deepEqual(milestoneDateParts("2025-10"), { kind: "month", label: "10/2025" });
    assert.deepEqual(milestoneDateParts("2021-05-23"), { kind: "day", label: "23/05/2021" });
    assert.equal(milestoneDateParts("hôm qua"), null);
  });

  it("charts our contact dates, not events in their life", () => {
    const psych = parseRelationTimeline("~2021-05-23|close|working|up|Họ được bổ nhiệm\n~2026-05-01|social|none|start|");
    const rows = trendItemsFromContacts(
      [
        "Ngày: 01/05/2026\nLoại: meet\nGặp cà phê",
        "Ngày: 20/06/2026\nLoại: call\nGọi hỏi tiến độ",
      ],
      psych,
    );
    assert.deepEqual(
      rows.map((row) => [row.date, row.relation, row.note]),
      [
        ["2026-05-01", "social", "Gặp cà phê"],
        ["2026-06-20", "social", "Gọi hỏi tiến độ"],
      ],
    );
    assert.equal(trendItemsFromContacts([], psych).length, 0);
    assert.equal(trendItemsFromContacts(["Ngày: 01/05/2026\nLoại: meet\nGặp"], parseRelationTimeline("~2026-05|close|||")).at(0)?.relation, "close");
  });

  it("tells the AI the milestones oldest first, and reads its comment", () => {
    const message = relationTrendUserMessage("Lê Viễn Đông", parseRelationTimeline(text), (_kind, value) => value);
    assert.ok(message.indexOf("01/2020") < message.indexOf("05/2026"));
    assert.ok(message.includes("quan hệ: close · hợp tác: working · xu hướng: recover — Kết nối lại"));
    assert.equal(parseRelationComment('{"comment":"Đang tốt lên.\\nNên hẹn gặp."}'), "Đang tốt lên. Nên hẹn gặp.");
    assert.equal(parseRelationComment("không phải json"), "");
  });
});
