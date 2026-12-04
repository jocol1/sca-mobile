import assert from "node:assert/strict";
import { test } from "node:test";
import { SCA_PROPOSABLE_KEYS } from "../constants";
import { SCA_FIELD_KEYS } from "../types";
import { POWER_SLOT_KEYS } from "./powerMap";
import { SCA_EXTRACT_KEYS, SCA_FIELD_GUIDE, scaFieldCatalog } from "./fieldGuide";

test("every field has a meaning", () => {
  for (const key of SCA_FIELD_KEYS) assert.ok(SCA_FIELD_GUIDE[key]?.meaning.trim(), key);
});

test("names, numbers, people and history are never guessed", () => {
  for (const key of ["alias", "full_name", "phone", "birth_date", "company", "title", "sector", "interaction", "life_event", "partner", "mentioned", ...POWER_SLOT_KEYS] as const) {
    assert.equal(SCA_FIELD_GUIDE[key].infer, false, key);
  }
});

test("analysis tabs may be reasoned out of the note", () => {
  for (const key of ["personality", "decision_style", "motive", "driver", "on_pressure", "strategy"] as const) {
    assert.equal(SCA_FIELD_GUIDE[key].infer, true, key);
  }
});

test("catalog groups fields by tab and keeps only the keys asked for", () => {
  const all = scaFieldCatalog();
  assert.ok(all.indexOf("[1 Hồ sơ nhân vật]") < all.indexOf("[2 Tâm lý & hành vi]"));
  assert.equal(SCA_EXTRACT_KEYS.length, all.split("\n").filter((line) => line.startsWith("- ")).length);

  const proposable = scaFieldCatalog(SCA_PROPOSABLE_KEYS);
  assert.doesNotMatch(proposable, /- phone \[/);
  assert.doesNotMatch(proposable, /- strategy \[/);
  assert.match(proposable, /- decision_style \[được suy luận\]/);
  assert.match(proposable, /- communication \[/);
  assert.match(proposable, /nên giao tiếp với họ/);
  const personalityLine = proposable.split("\n").find((line) => line.startsWith("- personality "));
  assert.match(personalityLine ?? "", /đoạn phân tích/);
  assert.doesNotMatch(personalityLine ?? "", /nối bằng/);
  const shiftLine = proposable.split("\n").find((line) => line.startsWith("- psych_shift "));
  assert.match(shiftLine ?? "", /liên hệ/);
  assert.match(shiftLine ?? "", /Không lấy mốc sự kiện của họ/);
  const eventLine = proposable.split("\n").find((line) => line.startsWith("- life_event "));
  assert.match(eventLine ?? "", /Mỗi mốc một proposal/);
});
