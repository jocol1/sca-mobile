import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { ScaSavedField } from "../types";
import { mentionedRows } from "./inlineEdit";
import { applyNetworkCleanup, mergeNetworkNotes, mergeNetworkPeople } from "./networkMerge";
import { namesForSlot } from "./powerMap";

const fact = (key: ScaSavedField["key"], value: string): ScaSavedField => ({ key, value, kind: "fact", excerpt: "" });

describe("mergeNetworkPeople", () => {
  it("drops a mentioned person into someone already on the network", () => {
    const fields = [fact("trusted", "Lê Viễn Đông"), fact("mentioned", "Anh Đông: luật sư Đà Nẵng"), fact("mentioned", "chị Lan")];
    const next = mergeNetworkPeople(
      fields,
      { kind: "network", name: "Lê Viễn Đông" },
      { kind: "mentioned", index: 1, value: "Anh Đông: luật sư Đà Nẵng", name: "Anh Đông" },
    );
    assert.deepEqual(
      mentionedRows(next)
        .filter((row) => row.value)
        .map((row) => row.value),
      ["chị Lan"],
    );
    assert.deepEqual(namesForSlot(next, "trusted"), ["Lê Viễn Đông"]);
  });

  it("moves the dropped person's roles onto the kept network person", () => {
    const fields = [fact("introducer", "Anh Cảnh"), fact("trusted", "Nguyễn Thắng Cảnh")];
    const next = mergeNetworkPeople(
      fields,
      { kind: "network", name: "Nguyễn Thắng Cảnh" },
      { kind: "network", name: "Anh Cảnh" },
    );
    assert.deepEqual(namesForSlot(next, "introducer"), ["Nguyễn Thắng Cảnh"]);
    assert.deepEqual(namesForSlot(next, "trusted"), ["Nguyễn Thắng Cảnh"]);
  });

  it("drops one mentioned person and leaves the other", () => {
    const fields = [fact("mentioned", "chị Lan — trợ lý"), fact("mentioned", "anh Minh — kế toán")];
    const next = mergeNetworkPeople(
      fields,
      { kind: "mentioned", index: 0, value: "chị Lan — trợ lý", name: "chị Lan" },
      { kind: "mentioned", index: 1, value: "anh Minh — kế toán", name: "anh Minh" },
    );
    assert.deepEqual(
      mentionedRows(next)
        .filter((row) => row.value)
        .map((row) => row.value),
      ["chị Lan — trợ lý"],
    );
  });

  it("does nothing when keep and drop are the same network person", () => {
    const fields = [fact("trusted", "Lê Viễn Đông")];
    assert.equal(mergeNetworkPeople(fields, { kind: "network", name: "Lê Viễn Đông" }, { kind: "network", name: "Anh Lê Viễn Đông" }), fields);
  });

  it("does nothing when keep and drop are the same mentioned row", () => {
    const fields = [fact("mentioned", "chị Lan")];
    const target = { kind: "mentioned", index: 0, value: "chị Lan", name: "chị Lan" } as const;
    assert.equal(mergeNetworkPeople(fields, target, { ...target }), fields);
  });

  it("keeps mentioned rows with the same value but different indexes distinct", () => {
    const fields = [fact("mentioned", "chị Lan"), fact("mentioned", "chị Lan")];
    const next = mergeNetworkPeople(fields,
      { kind: "mentioned", index: 0, value: "chị Lan", name: "chị Lan" },
      { kind: "mentioned", index: 1, value: "chị Lan", name: "chị Lan" });
    assert.deepEqual(mentionedRows(next).filter(row => row.value).map(row => row.value), ["chị Lan"]);
  });

  it("keeps the mentioned target when dropping a network target with the same name", () => {
    const fields = [fact("trusted", "chị Lan"), fact("mentioned", "chị Lan")];
    const next = mergeNetworkPeople(fields,
      { kind: "mentioned", index: 1, value: "chị Lan", name: "chị Lan" },
      { kind: "network", name: "chị Lan" });
    assert.deepEqual(namesForSlot(next, "trusted"), []);
    assert.deepEqual(mentionedRows(next).filter(row => row.value).map(row => row.value), ["chị Lan"]);
  });
});

describe("mergeNetworkNotes", () => {
  it("fills empty keep fields from the dropped person and appends notes", () => {
    const merged = mergeNetworkNotes(
      "Lê Viễn Đông",
      { personName: "Lê Viễn Đông", highlight: "Pháp chế", resources: "", note: "", company: "", title: "", sector: "", phone: "" },
      { personName: "Anh Đông", highlight: "", resources: "Luật sư", note: "Quê Đà Nẵng", company: "Thịnh Nguyên", title: "", sector: "", phone: "0903" },
      "Anh Đông: luật sư Đà Nẵng",
    );
    assert.equal(merged?.keep.company, "Thịnh Nguyên");
    assert.equal(merged?.keep.highlight, "Pháp chế");
    assert.equal(merged?.keep.resources, "Luật sư");
    assert.match(merged?.keep.note ?? "", /Quê Đà Nẵng/);
    assert.match(merged?.keep.note ?? "", /luật sư Đà Nẵng/);
    assert.equal(merged?.drop?.personName, "Anh Đông");
    assert.equal(merged?.drop?.note, "");
  });

  it("skips when there is nothing to move", () => {
    assert.equal(mergeNetworkNotes("A", { personName: "A", highlight: "x", resources: "", note: "", company: "", title: "", sector: "", phone: "" }, undefined), null);
  });
});

describe("emptied roles", () => {
  const fields = [fact("alias", "An"), fact("approver", "Chị Bình"), fact("trusted", "Anh Dũng")];

  it("junking the only person of a role leaves no blank row (the server rejects blank values)", () => {
    const next = applyNetworkCleanup(fields, [], [{ kind: "network", name: "Anh Dũng" }]);
    assert.deepEqual(next.map((field) => field.key), ["alias", "approver"]);
  });

  it("merging the only person of a role leaves no blank row", () => {
    const next = mergeNetworkPeople(fields, { kind: "network", name: "Chị Bình" }, { kind: "network", name: "Anh Dũng" });
    assert.ok(next.every((field) => field.value.trim()));
    assert.deepEqual(namesForSlot(next, "trusted"), ["Chị Bình"]);
  });
});
