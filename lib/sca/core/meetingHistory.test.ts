import assert from "node:assert/strict";
import { test } from "node:test";
import { meetingHistoryExcerpt, meetingHistoryValue, upsertMeetingHistoryFields } from "./meetingHistory";
import type { ScaSavedField } from "../types";

const name: ScaSavedField = { key: "full_name", value: "A", kind: "fact", excerpt: "" };

test("history note is the date plus title and place", () => {
  assert.equal(meetingHistoryExcerpt("e1"), "cal:e1");
  assert.equal(meetingHistoryValue("29/10/2026", "Gặp A", "Cafe"), "Ngày: 29/10/2026\nGặp A · Cafe");
  assert.equal(meetingHistoryValue("29/10/2026", "Gặp A"), "Ngày: 29/10/2026\nGặp A");
});

test("the same calendar event rewrites its row instead of duplicating", () => {
  const first = upsertMeetingHistoryFields([], "cal:1", "Ngày: 29/10/2026\nGặp A");
  assert.equal(first.added, true);
  const second = upsertMeetingHistoryFields(first.fields, "cal:1", "Ngày: 30/10/2026\nGặp A");
  assert.equal(second.added, false);
  assert.equal(second.fields.filter((field) => field.excerpt === "cal:1").length, 1);
  assert.equal(second.fields.find((field) => field.excerpt === "cal:1")?.value, "Ngày: 30/10/2026\nGặp A");
});

test("keeps other dossier fields and skips a new row when the dossier is full", () => {
  const next = upsertMeetingHistoryFields([name], "cal:1", "Ngày: 1\nX");
  assert.equal(next.fields.find((field) => field.key === "full_name")?.value, "A");
  const full = Array.from({ length: 80 }, (_, i) => ({ ...name, excerpt: `n${i}` }));
  assert.equal(upsertMeetingHistoryFields(full, "cal:new", "Ngày: 1\nX").added, false);
});
