import assert from "node:assert/strict";
import { test } from "node:test";
import { DISC_GUIDE, topCommGuides } from "./commGuide";

test("picks the strongest DISC and VAKAD letters, and skips empty scores", () => {
  assert.deepEqual(topCommGuides({ disc: {}, vakad: {}, note: "" }), []);
  const both = topCommGuides({ disc: { D: 80, S: 20 }, vakad: { AD: 70, V: 10 }, note: "" });
  assert.deepEqual(
    both.map((row) => row.code),
    ["D", "AD"],
  );
  assert.equal(both[0]?.entry, DISC_GUIDE.D);
  assert.deepEqual(
    topCommGuides({ disc: { I: 40 }, vakad: {}, note: "" }).map((row) => row.code),
    ["I"],
  );
});
