import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { ScaDossier } from "./types";
import {
  dossierHeadline,
  dossierMatchesListFilter,
  dossierMatchesQuery,
  hasRequiredIdentity,
  initialsOf,
  setField,
  sortDossiers,
} from "./person";

function person(name: string, fields: ScaDossier["fields"], extra: Partial<ScaDossier> = {}): ScaDossier {
  return { id: extra.id ?? "1", displayName: name, sourceText: name, fields, createdAt: extra.createdAt ?? "2026-10-21T00:00:00.000Z", ...extra };
}

describe("SCA list helpers (copied from /sca)", () => {
  it("initials take first and last words", () => {
    assert.equal(initialsOf("Nguyễn Văn A"), "NA");
    assert.equal(initialsOf("An"), "AN");
  });

  it("headline prefers alias then full name", () => {
    const dossier = person("Nguyễn Văn A", [
      { key: "full_name", value: "Nguyễn Văn A", kind: "fact", excerpt: "" },
      { key: "alias", value: "A Phú", kind: "fact", excerpt: "" },
    ]);
    assert.equal(dossierHeadline(dossier), "A Phú (Nguyễn Văn A)");
  });

  it("search matches name, phone, company", () => {
    const dossier = person("Nguyễn Văn A", [
      { key: "full_name", value: "Nguyễn Văn A", kind: "fact", excerpt: "" },
      { key: "phone", value: "0901234567", kind: "fact", excerpt: "" },
      { key: "company", value: "ABC", kind: "fact", excerpt: "" },
    ]);
    assert.equal(dossierMatchesQuery(dossier, "phú"), false);
    assert.equal(dossierMatchesQuery(dossier, "0901"), true);
    assert.equal(dossierMatchesQuery(dossier, "abc"), true);
  });

  it("favorite filter and pin sort", () => {
    const a = person("A", [], { id: "a", isFavorite: true, createdAt: "2026-01-01T00:00:00.000Z" });
    const b = person("B", [], { id: "b", pinnedAt: "2026-11-01T00:00:00.000Z", createdAt: "2026-01-02T00:00:00.000Z" });
    assert.equal(dossierMatchesListFilter(a, "favorite"), true);
    assert.equal(dossierMatchesListFilter(b, "favorite"), false);
    assert.deepEqual(sortDossiers([a, b]).map((row) => row.id), ["b", "a"]);
  });

  it("needs alias or full name to save", () => {
    assert.equal(hasRequiredIdentity([{ key: "phone", value: "1" }]), false);
    assert.equal(hasRequiredIdentity([{ key: "alias", value: "A Phú" }]), true);
  });

  it("setField replaces or drops a key", () => {
    const next = setField([{ key: "alias", value: "A", kind: "fact", excerpt: "" }], "alias", "B");
    assert.equal(next[0].value, "B");
    assert.equal(setField(next, "alias", " ").length, 0);
  });
});
