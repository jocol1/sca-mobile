import assert from "node:assert/strict";
import { test } from "node:test";
import { advisorById } from "./advisors";
import { meetingBriefUserMessage, parseMeetingBrief } from "./meetingBrief";
import type { ScaDossier } from "../types";

test("reads a meeting brief object and drops empty or overlong lists", () => {
  const parsed = parseMeetingBrief(
    JSON.stringify({
      opening: "Chào anh, em muốn hỏi về quỹ đất.",
      talkPoints: ["Giá", "", "Tiến độ"],
      avoid: ["Ép chốt hôm nay"],
      questions: ["Anh đang xem quỹ nào?"],
    }),
  );
  assert.equal(parsed?.opening, "Chào anh, em muốn hỏi về quỹ đất.");
  assert.deepEqual(parsed?.talkPoints, ["Giá", "Tiến độ"]);
  assert.deepEqual(parsed?.avoid, ["Ép chốt hôm nay"]);
  assert.equal(parseMeetingBrief("not json"), null);
  assert.equal(parseMeetingBrief("{}")?.opening, "");
});

test("includes the chosen advisor's lens in the meeting-brief prompt", () => {
  const advisor = advisorById("gia_hu");
  assert.ok(advisor);
  const dossier: ScaDossier = { id: "d1", displayName: "Ông A", sourceText: "", fields: [], createdAt: "2026-11-01T00:00:00Z" };
  const message = meetingBriefUserMessage(dossier, { title: "Gặp quỹ đất", when: "2026-11-04 09:00", location: "Q1" }, null, "", advisor);
  assert.ok(message.includes("Giả Hủ"));
  assert.ok(message.includes("Nỗi sợ"));
  assert.ok(message.includes("Gặp quỹ đất"));
});
