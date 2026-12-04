import assert from "node:assert/strict";
import { test } from "node:test";
import { upcomingForDossier, upcomingPlanActions } from "./upcomingMeetings";

const A = "669ceb71-28cb-452a-a645-31f8587d824a";
const B = "7a1ceb71-28cb-452a-a645-31f8587d824b";
const now = new Date("2026-11-06T10:00:00.000Z");

function event(id: string, start: string, end: string, dossier: string) {
  return { id, start_time: start, end_time: end, description: `/sca?id=${dossier}` };
}

test("keeps this person's future and in-progress meetings, drops past and other people", () => {
  const rows = upcomingForDossier(
    [
      event("past", "2026-11-05T09:00:00.000Z", "2026-11-05T10:00:00.000Z", A),
      event("live", "2026-11-06T09:30:00.000Z", "2026-11-06T11:00:00.000Z", A),
      event("later", "2026-12-01T02:00:00.000Z", "2026-12-01T03:00:00.000Z", A),
      event("other", "2026-12-01T02:00:00.000Z", "2026-12-01T03:00:00.000Z", B),
    ],
    A,
    now,
  );
  assert.deepEqual(
    rows.map((row) => row.id),
    ["live", "later"],
  );
});

test("open strategy steps show on upcoming; done rows drop", () => {
  const rows = upcomingPlanActions([
    { id: "later", title: "Gọi lại", kind: "task", date: "12/11/2026", status: "todo" },
    { id: "done", title: "Xong", kind: "task", date: "10/11/2026", status: "done" },
    { id: "meet", title: "Họp", kind: "event", date: "10/11/2026", status: "todo" },
    { id: "undated", title: "Soạn thư", kind: "task", date: "", status: "doing" },
    { id: "sooner", title: "Nhắn Zalo", kind: "task", date: "08/11/2026", status: "todo" },
  ]);
  assert.deepEqual(
    rows.map((row) => row.id),
    ["sooner", "meet", "later", "undated"],
  );
});
