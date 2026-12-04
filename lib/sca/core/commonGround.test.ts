import assert from "node:assert/strict";
import { test } from "node:test";
import { findCommonGround, pickStrongest } from "./commonGround";
import type { ScaDossier, ScaSavedField } from "../types";

function person(id: string, name: string, fields: ScaSavedField[], sourceText = name): ScaDossier {
  return { id, displayName: name, sourceText, createdAt: "2026-10-21T00:00:00Z", fields };
}
const fact = (key: ScaSavedField["key"], value: string): ScaSavedField => ({ key, value, kind: "fact", excerpt: "" });

const A = "669ceb71-28cb-452a-a645-31f8587d824a";
const B = "b476f253-1ba5-4bfa-aafe-7a38424f2379";
const C = "c476f253-1ba5-4bfa-aafe-7a38424f2379";

test("reports shared company and a shared person on the power map, not unique phones", () => {
  const found = findCommonGround([
    person(A, "Nam", [fact("full_name", "Nam"), fact("phone", "0901"), fact("company", "TNG"), fact("aligned", "A Phú")]),
    person(B, "Lan", [fact("full_name", "Lan"), fact("phone", "0902"), fact("company", "TNG"), fact("aligned", "A Phú\nChị Tư")]),
  ]);
  assert.deepEqual(
    found.facts.map((row) => [row.value, row.fields, row.who]),
    [
      ["TNG", ["company"], ["Nam", "Lan"]],
      ["A Phú", ["aligned"], ["Nam", "Lan"]],
    ],
  );
});

test("the same wording counts even when it sits on different fields of the dossier", () => {
  const found = findCommonGround([
    person(A, "Nam", [fact("company", "TNG")]),
    person(B, "Lan", [fact("personal_note", "Làm việc với TNG\nThích cafe")]),
  ]);
  const tng = found.facts.find((row) => row.value === "TNG");
  assert.ok(tng, "TNG on company vs inside a note should match");
  assert.deepEqual(tng?.who, ["Nam", "Lan"]);
});

test("picks sidebar notes that mention two of the people", () => {
  const found = findCommonGround(
    [person(A, "Nam", [fact("company", "AAA")]), person(B, "Lan", [fact("company", "BBB")])],
    [
      { id: "n1", title: "Họp", content: "Nam và Lan cùng học ĐH Luật" },
      { id: "n2", title: "Một mình Nam", content: "Nam thích cafe" },
    ],
  );
  assert.equal(found.notes.length, 1);
  assert.equal(found.notes[0]?.id, "n1");
  assert.deepEqual(found.notes[0]?.who, ["Nam", "Lan"]);
});

test("a full scan keeps every shared point, not only the biggest cluster", () => {
  const found = pickStrongest(
    findCommonGround([
      person(A, "Nam", [fact("company", "TNG"), fact("sector", "Giáo dục")]),
      person(B, "Lan", [fact("company", "TNG"), fact("sector", "Giáo dục")]),
      person(C, "Bình", [fact("company", "TNG"), fact("sector", "Xây dựng")]),
    ]),
  );
  assert.deepEqual(
    found.facts.map((row) => [row.value, row.who.length]),
    [
      ["TNG", 3],
      ["Giáo dục", 2],
    ],
  );
  assert.equal(found.people.length, 3);
});
