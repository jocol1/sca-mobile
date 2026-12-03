import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { parseCsvPreview } from "./csvImport.ts";

describe("parseCsvPreview", () => {
  it("suggests Vietnamese/English column map", () => {
    const csv = ["Họ tên,SĐT,Email,Công ty,Chức vụ", "An Nguyen,0901234567,a@x.com,Acme,CEO"].join("\n");
    const preview = parseCsvPreview(csv);
    assert.deepEqual(preview.headers, ["Họ tên", "SĐT", "Email", "Công ty", "Chức vụ"]);
    assert.equal(preview.rows.length, 1);
    assert.equal(preview.suggested.full_name, 0);
    assert.equal(preview.suggested.phone, 1);
    assert.equal(preview.suggested.email, 2);
    assert.equal(preview.suggested.company, 3);
    assert.equal(preview.suggested.title, 4);
  });

  it("falls back name to first column when header unknown", () => {
    const csv = ["ColA,ColB", "An,"].join("\n");
    const preview = parseCsvPreview(csv);
    assert.equal(preview.suggested.full_name, 0);
    assert.equal(preview.suggested.phone, -1);
  });
});
