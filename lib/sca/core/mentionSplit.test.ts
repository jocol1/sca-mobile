import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { mentionSplitUserMessage, parseMentionSplit } from "./mentionSplit";

describe("mention split", () => {
  const texts = ["Lê Minh Tuấn (A Tuấn): Bí thư quận ủy Q7", "Vinh", "Cháu ruột ông Lê Minh Tuấn: học ở nước ngoài"];

  it("numbers the sentences for the AI", () => {
    assert.equal(mentionSplitUserMessage(texts), "1. Lê Minh Tuấn (A Tuấn): Bí thư quận ủy Q7\n2. Vinh\n3. Cháu ruột ông Lê Minh Tuấn: học ở nước ngoài");
  });

  it("reads the AI answer in order", () => {
    const raw = '```json\n{"items":[{"name":"Lê Minh Tuấn (A Tuấn)","title":"Bí thư quận ủy Q7","note":"Bí thư quận ủy Q7."},{"name":"Vinh","note":""},{"name":"Cháu ông Tuấn","title":"","note":"Học ở nước ngoài."}]}\n```';
    assert.deepEqual(parseMentionSplit(raw, texts), [
      { name: "Lê Minh Tuấn (A Tuấn)", title: "Bí thư quận ủy Q7", company: "", sector: "", phone: "", note: "Bí thư quận ủy Q7." },
      { name: "Vinh", title: "", company: "", sector: "", phone: "", note: "" },
      { name: "Cháu ông Tuấn", title: "", company: "", sector: "", phone: "", note: "Học ở nước ngoài." },
    ]);
  });

  it("falls back to the colon split for an item the AI left out or answered badly", () => {
    const parsed = parseMentionSplit('{"items":[{"name":"","note":"x"}]}', texts);
    assert.deepEqual(parsed[0], { name: "Lê Minh Tuấn (A Tuấn)", title: "", company: "", sector: "", phone: "", note: "Bí thư quận ủy Q7" });
    assert.deepEqual(parsed[2], { name: "Cháu ruột ông Lê Minh Tuấn", title: "", company: "", sector: "", phone: "", note: "học ở nước ngoài" });
    assert.deepEqual(parseMentionSplit("không phải json", ["Vinh"]), [{ name: "Vinh", title: "", company: "", sector: "", phone: "", note: "" }]);
  });
});
