import assert from "node:assert/strict";
import { test } from "node:test";
import type { ScaSavedField } from "../types";
import { defaultShareKeys, formatSharedFields, shareableFields } from "./shareContact";

const field = (key: ScaSavedField["key"], value: string): ScaSavedField => ({
  key,
  value,
  kind: "fact",
  excerpt: "",
});

test("shareable fields skip blanks, portrait and strategy, and join repeated keys", () => {
  const rows = shareableFields([
    field("alias", "A Phú"),
    field("full_name", "Nguyễn Văn Phú"),
    field("phone", "0901"),
    field("portrait", "{}"),
    field("strategy", "{\"v\":1}"),
    field("life_event", "Ngày: 23/05/2021\nPhó TGĐ"),
    field("life_event", "Ngày: 12/03/2024\nHội nghị"),
    field("personality", "  "),
    field("commitment", "cũ"),
  ]);
  assert.deepEqual(
    rows.map((row) => row.key),
    ["alias", "full_name", "phone", "life_event"],
  );
  assert.equal(rows.find((row) => row.key === "life_event")?.value, "Ngày: 23/05/2021\nPhó TGĐ\nNgày: 12/03/2024\nHội nghị");
});

test("profile rows start ticked; copy only the keys the user kept", () => {
  const rows = shareableFields([
    field("alias", "A Phú"),
    field("phone", "0901"),
    field("personality", "Điềm tĩnh"),
  ]);
  assert.deepEqual(defaultShareKeys(rows), ["alias", "phone"]);
  assert.equal(
    formatSharedFields(rows, ["alias", "personality"], (key) => key),
    "alias: A Phú\npersonality: Điềm tĩnh",
  );
});
