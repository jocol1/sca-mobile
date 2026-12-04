import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { parseAgentInput } from "./assistantAgent";

describe("assistant agent input", () => {
  it("validates input and trims history", () => {
    assert.throws(() => parseAgentInput({ message: " " }), /Nhập câu hỏi/);
    const turns = Array.from({ length: 12 }, (_, index) => ({ role: index % 2 ? "assistant" : "user", text: `t${index}` }));
    const input = parseAgentInput({ message: "tại sao", place: "source", history: [...turns, { role: "system", text: "x" }] });
    assert.equal(input.place, "source");
    assert.equal(input.history.length, 8);
    assert.equal(input.history.at(-1)?.text, "t11");
  });

  it("defaults to Smart and keeps each turn's summary", () => {
    const input = parseAgentInput({ message: "hi", history: [{ role: "assistant", text: "a", summary: "Đã tra: search_people." }] });
    assert.equal(input.place, "smart");
    assert.equal(input.history[0]?.summary, "Đã tra: search_people.");
  });

  it("accepts Chat AI as a place", () => {
    assert.equal(parseAgentInput({ message: "ai ở Đà Nẵng", place: "chat" }).place, "chat");
  });
});
