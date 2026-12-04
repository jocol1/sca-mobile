import assert from "node:assert/strict";
import { test } from "node:test";
import { contactSourceKey, draftFromDirectoryRow, fieldsFromDirectoryRow, phoneFromSourceRow, readSourceKey, splitSourceKey, wrapSourceText } from "./fromDirectory";

test("source key splits on the first colon", () => {
  assert.deepEqual(splitSourceKey("external:abc"), { source: "external", source_ref: "abc" });
  assert.equal(splitSourceKey("external:"), null);
});

test("promoted source key round-trips in source text", () => {
  const key = contactSourceKey("external", "abc");
  const text = wrapSourceText(key, "Gặp ở sự kiện");
  assert.equal(readSourceKey(text), "external:abc");
  assert.ok(text.includes("Gặp ở sự kiện"));
});

test("directory row maps alias first, then name, title, company", () => {
  const fields = fieldsFromDirectoryRow({
    source: "external",
    source_ref: "1",
    nickname: "A Phú",
    full_name: "Nguyễn Văn Phú",
    job_title: "Tổng giám đốc",
    company: "ABC",
    phone: "0901234567",
    industry: "Bất động sản",
  });
  assert.deepEqual(
    fields.map((field) => [field.key, field.value]),
    [
      ["alias", "A Phú"],
      ["full_name", "Nguyễn Văn Phú"],
      ["phone", "0901234567"],
      ["company", "ABC"],
      ["title", "Tổng giám đốc"],
      ["sector", "Bất động sản"],
    ],
  );
});

test("source phone prefers mobile over landline", () => {
  assert.equal(phoneFromSourceRow({ phone: "0901", phone_landline: "0281" }), "0901");
  assert.equal(phoneFromSourceRow({ phone: "  ", phone_landline: "0281" }), "0281");
  assert.equal(phoneFromSourceRow(null), "");
});

test("row without alias or name cannot become a smart contact", () => {
  assert.equal(
    draftFromDirectoryRow({ source: "external", source_ref: "1", company: "ABC" }),
    null,
  );
});
