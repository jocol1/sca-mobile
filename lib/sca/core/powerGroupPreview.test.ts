import assert from "node:assert/strict";
import { test } from "node:test";
import { filterPowerGroupRows, powerGroupCount, powerGroupPreview, powerGroupStats } from "./powerGroupPreview";

const TEN = ["A", "B", "C", "D", "E", "F", "G", "H", "I", "J"];

test("diagram count ignores blank rows and does not grow with the list", () => {
  assert.equal(powerGroupCount([]), 0);
  assert.equal(powerGroupCount(["", "  "]), 0);
  assert.equal(powerGroupCount(TEN), 10);
  assert.equal(powerGroupCount(["A", "", "B"]), 2);
});

test("group stats split known dossiers from names that still need a contact", () => {
  assert.deepEqual(powerGroupStats(["A", "", "B", "C"], (name) => name === "A" || name === "C"), {
    total: 3,
    known: 2,
    unknown: 1,
    shown: ["A", "B", "C"],
  });
  assert.deepEqual(powerGroupStats(["A", "B"]).known, 0);
});

test("quick view shows at most three people and the leftover count", () => {
  assert.deepEqual(powerGroupPreview([]), { shown: [], rest: 0, total: 0 });
  assert.deepEqual(powerGroupPreview(["A"]), { shown: ["A"], rest: 0, total: 1 });
  assert.deepEqual(powerGroupPreview(["A", "B", "C"]), { shown: ["A", "B", "C"], rest: 0, total: 3 });
  assert.deepEqual(powerGroupPreview(TEN), { shown: ["A", "B", "C"], rest: 7, total: 10 });
});

test("panel search and known/unknown filter do not drop other rows from the source list", () => {
  const names = ["Nguyễn Văn A", "Trần Văn B", "", "Lê Văn C"];
  const known = (name: string) => name === "Nguyễn Văn A";
  assert.deepEqual(
    filterPowerGroupRows(names, "văn", "all", known).map((row) => row.name),
    ["Nguyễn Văn A", "Trần Văn B", "", "Lê Văn C"],
  );
  assert.deepEqual(
    filterPowerGroupRows(names, "", "known", known).map((row) => row.name),
    ["Nguyễn Văn A"],
  );
  assert.deepEqual(
    filterPowerGroupRows(names, "", "unknown", known).map((row) => row.name),
    ["Trần Văn B", "Lê Văn C"],
  );
  assert.equal(names.length, 4);
});
