import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { networkCleanupUserMessage, parseNetworkCleanup, type CleanupPerson } from "./networkCleanup";

const people: CleanupPerson[] = [
  { id: "N1", group: "network", label: "A Cảnh Q7 (Nguyễn Thắng Cảnh)", detail: "Ai chịu ảnh hưởng từ họ?" },
  { id: "N2", group: "network", label: "Nguyên Đà Nẵng", detail: "Ai giới thiệu?" },
  { id: "M1", group: "mentioned", label: "Anh Nguyễn Thắng Cảnh", detail: "Anh Nguyễn Thắng Cảnh - quê Đà Nẵng" },
  { id: "M2", group: "mentioned", label: "Luật sư Đông giới thiệu" },
  { id: "M3", group: "mentioned", label: "Chị Tươi", detail: "Chị Tươi: Vụ phó vụ 1" },
  { id: "M4", group: "mentioned", label: "Chị Nguyễn Thị Tươi", detail: "Chị Nguyễn Thị Tươi - Vụ phó" },
];

describe("network cleanup", () => {
  it("lists each person with its id, group and what is known", () => {
    const message = networkCleanupUserMessage(people);
    assert.match(message, /^N1 \[mạng lưới\] A Cảnh Q7 \(Nguyễn Thắng Cảnh\) — Ai chịu ảnh hưởng từ họ\?/);
    assert.match(message, /\nM2 \[được nhắc\] Luật sư Đông giới thiệu\n/);
  });

  it("keeps the person on the network even when the AI picked a mentioned one", () => {
    const plan = parseNetworkCleanup(JSON.stringify({ merge: [{ keep: "M1", drop: ["N1"], reason: "cùng người" }] }), people);
    assert.deepEqual(plan.merges, [{ keep: "N1", drops: ["M1"], reason: "cùng người" }]);
  });

  it("merges mentioned people together, and lists junk", () => {
    const plan = parseNetworkCleanup(
      JSON.stringify({ merge: [{ keep: "M4", drop: ["M3"] }], junk: [{ id: "M2", reason: "lời giới thiệu" }, { id: "N2", reason: "địa danh" }] }),
      people,
    );
    assert.deepEqual(plan.merges, [{ keep: "M4", drops: ["M3"], reason: "" }]);
    assert.deepEqual(plan.junk.map((row) => row.id), ["M2", "N2"]);
  });

  it("drops unknown ids, ids used twice, a group of one, and junk that is also merged", () => {
    const plan = parseNetworkCleanup(
      JSON.stringify({
        merge: [
          { keep: "N1", drop: ["M1", "X9", "M1"] },
          { keep: "M1", drop: ["M3"] },
          { keep: "M4", drop: [] },
        ],
        junk: [{ id: "N1" }, { id: "M2" }, { id: "M2" }],
      }),
      people,
    );
    assert.deepEqual(plan.merges, [{ keep: "N1", drops: ["M1"], reason: "" }]);
    assert.deepEqual(plan.junk.map((row) => row.id), ["M2"]);
  });

  it("is an empty plan for a reply that is not JSON", () => {
    assert.deepEqual(parseNetworkCleanup("xin lỗi", people), { merges: [], junk: [] });
  });
});
