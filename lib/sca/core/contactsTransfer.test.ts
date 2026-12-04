import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { ScaDossier } from "../types";
import { addImportResults, buildContactsFile, contactIdentity, contactsFileName, readContactsFile, sameContact } from "./contactsTransfer";

const dossier = (over: Partial<ScaDossier> = {}): ScaDossier => ({
  id: "1",
  displayName: "A Đông luật sư",
  sourceText: "Gặp ở hội thảo",
  fields: [
    { key: "alias", value: "A Đông luật sư", kind: "fact", excerpt: "" },
    { key: "phone", value: "0901 234 567", kind: "fact", excerpt: "" },
  ],
  createdAt: "2026-01-01T00:00:00Z",
  ...over,
});

describe("contacts file", () => {
  it("round-trips what makes a contact and drops ids and dates", () => {
    const file = buildContactsFile([dossier({ sourceKey: "dir:1" })], new Date("2026-11-09T05:00:00Z"));
    assert.equal(file.count, 1);
    assert.equal(file.exportedAt, "2026-11-09T05:00:00.000Z");
    const back = readContactsFile(JSON.stringify(file)) as { displayName: string; sourceKey?: string; id?: string }[];
    assert.equal(back[0]!.displayName, "A Đông luật sư");
    assert.equal(back[0]!.sourceKey, "dir:1");
    assert.equal(back[0]!.id, undefined);
  });

  it("names the file by day", () => {
    assert.equal(contactsFileName(new Date("2026-11-09T05:00:00Z")), "smart-contact-2026-11-09.json");
  });

  it("refuses text that is not a Smart Contact export", () => {
    assert.throws(() => readContactsFile("không phải json"), /notJson/);
    assert.throws(() => readContactsFile('{"hello":1}'), /notExport/);
    assert.throws(() => readContactsFile('{"format":"smart-contact-export","version":99,"contacts":[]}'), /newerVersion/);
  });

  it("reads a file saved with a byte-order mark", () => {
    const text = `﻿${JSON.stringify(buildContactsFile([dossier()]))}`;
    assert.equal(readContactsFile(text).length, 1);
  });
});

describe("contact identity", () => {
  it("is the same contact for the same name, ignoring titles and phone spacing", () => {
    const a = contactIdentity("Anh Hùng", [{ key: "phone", value: "0901 234 567" }]);
    const b = contactIdentity("hùng", [{ key: "phone", value: "0901234567" }]);
    assert.equal(sameContact(a, b), true);
  });

  it("differs when both have a phone and the phones differ", () => {
    const a = contactIdentity("Hùng", [{ key: "phone", value: "0901234567" }]);
    const b = contactIdentity("Hùng", [{ key: "phone", value: "0988888888" }]);
    assert.equal(sameContact(a, b), false);
  });

  it("matches on the name alone when one side has no phone, never on an empty name", () => {
    assert.equal(sameContact(contactIdentity("Hùng", []), contactIdentity("Hùng", [{ key: "phone", value: "0901234567" }])), true);
    assert.equal(sameContact(contactIdentity("", []), contactIdentity("", [])), false);
  });

  it("adds import counts", () => {
    assert.deepEqual(addImportResults({ created: 1, skipped: 2, failed: 3 }, { created: 4, skipped: 5, failed: 6 }), { created: 5, skipped: 7, failed: 9 });
  });
});
