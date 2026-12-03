import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { e164ToAuthKey, toE164Vn } from "./phone";

describe("toE164Vn", () => {
  it("accepts local 0-prefix mobiles", () => {
    assert.equal(toE164Vn("0901234567"), "+84901234567");
    assert.equal(toE164Vn("0912 345 678"), "+84912345678");
  });

  it("accepts +84 and 84", () => {
    assert.equal(toE164Vn("+84901234567"), "+84901234567");
    assert.equal(toE164Vn("84901234567"), "+84901234567");
  });

  it("rejects junk", () => {
    assert.equal(toE164Vn(""), null);
    assert.equal(toE164Vn("123"), null);
    assert.equal(toE164Vn("+15551234567"), null);
  });
});

describe("e164ToAuthKey", () => {
  it("strips plus", () => {
    assert.equal(e164ToAuthKey("+84901234567"), "84901234567");
  });
});
