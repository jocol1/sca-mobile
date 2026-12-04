import assert from "node:assert/strict";
import { test } from "node:test";
import type { ScaDossier } from "../types";
import {
  dossierHeadline,
  dossierListNames,
  findDossierByName,
  dossierMatchesListFilter,
  dossierMatchesQuery,
  dossierMeta,
  dossierSubtitle,
  initialsOf,
  knownPeopleDirectory,
  mapNameOf,
  matchKnownPerson,
  nameWithAlias,
  dossierShareText,
  duplicateSaveInput,
  sortDossiers,
  zaloHref,
  chatPhoneOf,
  corePersonName,
} from "./person";

function person(name: string, fields: ScaDossier["fields"]): ScaDossier {
  return { id: "1", displayName: name, sourceText: name, fields, createdAt: "2026-10-21T00:00:00.000Z" };
}

test("initials take first and last words", () => {
  assert.equal(initialsOf("Nguyễn Văn A"), "NA");
  assert.equal(initialsOf("An"), "AN");
  assert.equal(initialsOf("  "), "?");
});

test("list search matches this person's name, alias, phone, or company", () => {
  const dossier = person("Nguyễn Văn A", [
    { key: "full_name", value: "Nguyễn Văn A", kind: "fact", excerpt: "" },
    { key: "alias", value: "A Phú", kind: "fact", excerpt: "" },
    { key: "phone", value: "0901234567", kind: "fact", excerpt: "" },
    { key: "company", value: "ABC", kind: "fact", excerpt: "" },
    { key: "title", value: "Tổng giám đốc", kind: "fact", excerpt: "" },
    { key: "birth_date", value: "12/03/1975", kind: "fact", excerpt: "" },
  ]);
  assert.equal(dossierMatchesQuery(dossier, "văn a"), true);
  assert.equal(dossierMatchesQuery(dossier, "a phú"), true);
  assert.equal(dossierMatchesQuery(dossier, "0901"), true);
  assert.equal(dossierMatchesQuery(dossier, "abc"), true);
  assert.equal(dossierMatchesQuery(dossier, "1975"), true);
  assert.equal(dossierMatchesQuery(dossier, "xyz"), false);
  assert.equal(dossierHeadline(dossier), "A Phú (Nguyễn Văn A)");
  assert.equal(nameWithAlias("Nguyễn Văn A", "Nguyễn Văn A"), "Nguyễn Văn A");
  assert.equal(nameWithAlias("", "A Phú"), "A Phú");
  assert.equal(nameWithAlias("Nguyễn Văn A", ""), "Nguyễn Văn A");
  assert.deepEqual(dossierMeta(dossier), {
    alias: "A Phú",
    phone: "0901234567",
    title: "Tổng giám đốc",
    company: "ABC",
    sector: "",
  });
  assert.equal(dossierSubtitle(dossierMeta(dossier)), "Tổng giám đốc · ABC");
  assert.deepEqual(dossierListNames(dossier), { primary: "A Phú", secondary: "Nguyễn Văn A" });
  assert.deepEqual(
    dossierListNames(person("A Phú", [{ key: "alias", value: "A Phú", kind: "fact", excerpt: "" }])),
    { primary: "A Phú", secondary: "" },
  );
});

test("desktop list filters all, recent, company, and favorite", () => {
  const now = Date.parse("2026-10-21T12:00:00.000Z");
  const recent = person("A", [{ key: "company", value: "ABC", kind: "fact", excerpt: "" }]);
  const old = { ...recent, createdAt: "2026-01-01T00:00:00.000Z", fields: [] };
  assert.equal(dossierMatchesListFilter(recent, "all", now), true);
  assert.equal(dossierMatchesListFilter(recent, "recent", now), true);
  assert.equal(dossierMatchesListFilter(old, "recent", now), false);
  assert.equal(dossierMatchesListFilter(recent, "company", now), true);
  assert.equal(dossierMatchesListFilter(old, "company", now), false);
  assert.equal(dossierMatchesListFilter(recent, "favorite", now), false);
});

test("finds a saved person by name or alias, ignoring case and spacing", () => {
  const phu = {
    id: "1",
    displayName: "A Phú",
    sourceText: "",
    createdAt: "2026-10-21T00:00:00Z",
    fields: [{ key: "full_name" as const, value: "Nguyễn Văn Phú", kind: "fact" as const, excerpt: "" }],
  };
  assert.equal(findDossierByName([phu], "  nguyễn  văn phú ")?.id, "1");
  assert.equal(findDossierByName([phu], "a phú")?.id, "1");
  assert.equal(findDossierByName([phu], "Trần Minh"), undefined);
  assert.equal(findDossierByName([phu], " "), undefined);
});

test("treats honorifics and parentheticals as the same person", () => {
  assert.equal(corePersonName("Ông Lê Minh Tuấn (Chú ruột, có trong Smart Contact)"), "lê minh tuấn");
  assert.equal(corePersonName("Ông Lê Minh Tuấn"), corePersonName("Lê Minh Tuấn"));
  const tuan = {
    id: "2",
    displayName: "Ông Lê Minh Tuấn (Chú ruột, có trong Smart Contact)",
    sourceText: "",
    createdAt: "2026-10-21T00:00:00Z",
    fields: [{ key: "full_name" as const, value: "Lê Minh Tuấn", kind: "fact" as const, excerpt: "" }],
  };
  assert.equal(findDossierByName([tuan], "Ông Lê Minh Tuấn")?.id, "2");
  assert.equal(findDossierByName([tuan], "Lê Minh Tuấn")?.id, "2");
  assert.equal(findDossierByName([tuan], "Lê Minh Tuấn — chú ruột")?.id, "2");
});

test("marks a unique longer Smart name so the network can show them already picked", () => {
  const phu = {
    id: "1",
    displayName: "A Phú",
    sourceText: "",
    createdAt: "2026-10-21T00:00:00Z",
    fields: [
      { key: "full_name" as const, value: "Nguyễn Văn Phú", kind: "fact" as const, excerpt: "" },
      { key: "alias" as const, value: "A Phú", kind: "fact" as const, excerpt: "" },
    ],
  };
  const other = {
    id: "2",
    displayName: "Trần Văn Phú",
    sourceText: "",
    createdAt: "2026-10-21T00:00:00Z",
    fields: [{ key: "full_name" as const, value: "Trần Văn Phú", kind: "fact" as const, excerpt: "" }],
  };
  assert.equal(matchKnownPerson([phu], "Văn Phú")?.id, "1");
  assert.equal(matchKnownPerson([phu], "Ông Nguyễn Văn Phú — sếp")?.id, "1");
  assert.equal(matchKnownPerson([phu], "Phú"), undefined);
  assert.equal(matchKnownPerson([phu, other], "Văn Phú"), undefined);
  assert.equal(mapNameOf(phu), "Nguyễn Văn Phú");
  assert.deepEqual(knownPeopleDirectory([phu], ["Nguyễn Văn Phú"]), []);
  assert.deepEqual(knownPeopleDirectory([phu]), ["Nguyễn Văn Phú (alias: A Phú)"]);
});

test("headline and meta stay readable when fields are missing", () => {
  const broken = { id: "9", displayName: "Chị Lan", sourceText: "", createdAt: "", fields: undefined as never };
  assert.equal(dossierHeadline(broken), "Chị Lan");
  assert.deepEqual(dossierMeta(broken), { alias: "", phone: "", title: "", company: "", sector: "" });
});

test("pinned people sit at the top, newest pin first, favorites do not move", () => {
  const older = { ...person("A", []), id: "a", createdAt: "2026-01-01T00:00:00.000Z", isFavorite: true };
  const newer = { ...person("B", []), id: "b", createdAt: "2026-10-01T00:00:00.000Z" };
  const pinnedOld = { ...person("C", []), id: "c", createdAt: "2026-02-01T00:00:00.000Z", pinnedAt: "2026-10-01T00:00:00.000Z" };
  const pinnedNew = { ...person("D", []), id: "d", createdAt: "2026-03-01T00:00:00.000Z", pinnedAt: "2026-11-01T00:00:00.000Z" };
  assert.deepEqual(
    sortDossiers([older, newer, pinnedOld, pinnedNew]).map((row) => row.id),
    ["d", "c", "b", "a"],
  );
});

test("the favorite filter keeps starred people only", () => {
  const base = { displayName: "A", sourceText: "", createdAt: "2026-10-21T00:00:00Z", fields: [] };
  assert.equal(dossierMatchesListFilter({ ...base, id: "1", isFavorite: true }, "favorite"), true);
  assert.equal(dossierMatchesListFilter({ ...base, id: "2", isFavorite: false }, "favorite"), false);
  assert.equal(dossierMatchesListFilter({ ...base, id: "3" }, "favorite"), false);
});

test("zalo link keeps only digits and needs a real number", () => {
  assert.equal(zaloHref("0901 234 567"), "https://zalo.me/0901234567");
  assert.equal(zaloHref("+84 901.234.567"), "https://zalo.me/84901234567");
  assert.equal(zaloHref("12"), null);
  assert.equal(zaloHref(""), null);
});

test("in-app chat uses a normalized phone, not an HR source id", () => {
  assert.equal(chatPhoneOf("0901 234 567"), "0901234567");
  assert.equal(chatPhoneOf("+84 901.234.567"), "0901234567");
  assert.equal(chatPhoneOf("12"), null);
  assert.equal(chatPhoneOf(""), null);
});

test("share text lists name, role, phone and sector but not the introducer", () => {
  const dossier = person("Nguyễn Văn A", [
    { key: "full_name", value: "Nguyễn Văn A", kind: "fact", excerpt: "" },
    { key: "title", value: "Giám đốc", kind: "fact", excerpt: "" },
    { key: "company", value: "ABC", kind: "fact", excerpt: "" },
    { key: "phone", value: "0901234567", kind: "fact", excerpt: "" },
    { key: "sector", value: "Bất động sản", kind: "fact", excerpt: "" },
    { key: "introducer", value: "Anh B", kind: "fact", excerpt: "" },
  ]);
  assert.equal(
    dossierShareText(dossier, "SĐT", "Lĩnh vực"),
    "Nguyễn Văn A\nGiám đốc · ABC\nSĐT: 0901234567\nLĩnh vực: Bất động sản",
  );
  assert.equal(dossierShareText(person("Chỉ Tên", []), "SĐT", "Lĩnh vực"), "Chỉ Tên");
});

test("a duplicate keeps the fields, marks the name, and drops the source link", () => {
  const input = duplicateSaveInput({
    id: "1",
    displayName: "A Phú",
    sourceText: "source:external:abc\nGặp ở hội thảo",
    fields: [
      { key: "alias", value: "A Phú", kind: "fact", excerpt: "" },
      { key: "full_name", value: "Nguyễn Văn Phú", kind: "fact", excerpt: "" },
      { key: "phone", value: "0901", kind: "fact", excerpt: "" },
    ],
    createdAt: "2026-10-21T00:00:00.000Z",
  });
  assert.equal(input.sourceText, "Gặp ở hội thảo");
  assert.equal(input.fields.find((field) => field.key === "alias")?.value, "A Phú (bản sao)");
  assert.equal(input.fields.find((field) => field.key === "full_name")?.value, "Nguyễn Văn Phú");
});
