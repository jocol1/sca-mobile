import assert from "node:assert/strict";
import test from "node:test";
import { fromLocalInput, toLocalInput } from "./localTime";

test("a meeting time survives edit and save unchanged", () => {
  const iso = new Date(2026, 11, 4, 9, 30).toISOString();
  assert.equal(toLocalInput(iso), "2026-12-04T09:30");
  assert.equal(fromLocalInput(toLocalInput(iso)), iso);
});

test("text that is not a date is refused", () => {
  for (const bad of ["", "mai", "2026-02-31T09:00", "2026-12-04T25:00", "2026-12-04"]) assert.equal(fromLocalInput(bad), null, bad);
});
