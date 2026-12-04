import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { extractJson, parseTruncatedJson } from "./extractJson";

describe("extractJson", () => {
  it("reads a whole reply, with or without a code fence", () => {
    assert.deepEqual(extractJson('{"a":1}'), { a: 1 });
    assert.deepEqual(extractJson('```json\n{"a":[1,2]}\n```'), { a: [1, 2] });
  });

  it("is null for a reply cut off, so callers that need whole items can decide", () => {
    assert.equal(extractJson('{"a":[1,2,'), null);
    assert.equal(extractJson("Xin lỗi, tôi không làm được."), null);
  });
});

describe("parseTruncatedJson", () => {
  it("keeps what a reply cut off by the token limit already wrote", () => {
    const cut = '{"proposals":[{"id":"p1","key":"position","value":"Nắm thực quyền"},{"id":"p2","key":"capability","value":"Pháp lý, thủ';
    const data = parseTruncatedJson(cut) as { proposals: { id: string; value: string }[] };
    assert.equal(data.proposals[0]!.value, "Nắm thực quyền");
    assert.equal(data.proposals[1]!.id, "p2");
  });

  it("drops a key that has no value yet and a trailing comma", () => {
    assert.deepEqual(parseTruncatedJson('{"a":1,"b":'), { a: 1 });
    assert.deepEqual(parseTruncatedJson('```json\n{"a":[1,2,'), { a: [1, 2] });
  });

  it("is null when nothing is open or there is no JSON", () => {
    assert.equal(parseTruncatedJson('{"a":1}'), null);
    assert.equal(parseTruncatedJson("không có JSON"), null);
  });
});
