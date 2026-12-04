import assert from "node:assert/strict";
import { test } from "node:test";
import type { ScaDossier } from "../types";
import { findSmartDuplicatePairs, mergeSmartFields } from "./duplicates";

function person(id: string, name: string, fields: ScaDossier["fields"] = [], archivedAt: string | null = null): ScaDossier {
  return { id, displayName: name, sourceText: name, fields, createdAt: "2026-10-21T00:00:00.000Z", archivedAt };
}
const field = (key: ScaDossier["fields"][number]["key"], value: string) => ({ key, value, kind: "fact" as const, excerpt: "" });

test("same name or same phone makes a pair; archived people are skipped", () => {
  const pairs = findSmartDuplicatePairs([
    person("1", "Thầy Cần"),
    person("2", " thầy  cần ", [field("phone", "0859 909 294")]),
    person("3", "Lê Quốc Bảo", [field("phone", "0859909294")]),
    person("4", "Thầy Cần", [], "2026-10-27T00:00:00Z"),
    person("5", "Vinh"),
  ]);
  assert.deepEqual(
    pairs.map((pair) => [pair.a.id, pair.b.id, pair.reason]),
    [
      ["1", "2", "cùng tên"],
      ["2", "3", "cùng số điện thoại"],
    ],
  );
});

test("an alias that equals another person's name counts as the same name", () => {
  const pairs = findSmartDuplicatePairs([person("1", "Thầy hiệu trưởng", [field("alias", "Chúng")]), person("2", "Chúng")]);
  assert.equal(pairs.length, 1);
});

test("merging keeps the kept person's values and adds what only the other has", () => {
  const merged = mergeSmartFields(
    [field("phone", "0901"), field("company", "")],
    [field("phone", "0988"), field("company", "ABC"), field("title", "Hiệu trưởng")],
  );
  assert.deepEqual(merged.map((item) => [item.key, item.value]), [
    ["phone", "0901"],
    ["company", "ABC"],
    ["title", "Hiệu trưởng"],
  ]);
});
