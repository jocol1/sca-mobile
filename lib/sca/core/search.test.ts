import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { ScaDossier, ScaSavedField } from "../types";
import { mergeSearches, searchDossiers, searchTerms } from "./search";

function person(id: string, name: string, extra: Partial<Record<ScaSavedField["key"], string>> = {}): ScaDossier {
  const fields: ScaSavedField[] = [
    { key: "full_name", value: name, kind: "fact", excerpt: "" },
    ...Object.entries(extra).map(([key, value]) => ({ key: key as ScaSavedField["key"], value: value ?? "", kind: "fact" as const, excerpt: "" })),
  ];
  return { id, displayName: name, sourceText: "", createdAt: "2026-10-01T00:00:00Z", fields };
}

const PEOPLE = [
  person("1", "Nguyễn Văn Dũng", { company: "Sun Group Đà Nẵng" }),
  person("2", "Trần Dũng", { personal_note: "Sống ở Hà Nội" }),
  person("3", "Lê Thị Dung", { experience: "10 năm BĐS Đà Nẵng" }),
  person("4", "Phạm Minh", { sector: "Ngân hàng" }),
];

describe("searchDossiers", () => {
  it("drops question words", () => {
    assert.deepEqual(searchTerms("Ai tên Dũng ở Đà Nẵng?"), ["dũng", "đà", "nẵng"]);
  });

  it("finds everyone matching all terms, accents exact", () => {
    const result = searchDossiers(PEOPLE, "ai tên Dũng ở Đà Nẵng");
    assert.equal(result.exact, true);
    assert.deepEqual(result.dossiers.map((item) => item.id), ["1"]);
  });

  it("matches without accents across Dũng and Dung", () => {
    const result = searchDossiers(PEOPLE, "dung da nang");
    assert.deepEqual(result.dossiers.map((item) => item.id).sort(), ["1", "3"]);
  });

  it("falls back to closest partial matches", () => {
    const result = searchDossiers(PEOPLE, "Dũng ở Huế");
    assert.equal(result.exact, false);
    assert.deepEqual(result.dossiers.map((item) => item.id).sort(), ["1", "2"]);
  });

  it("returns nothing for an empty query", () => {
    assert.deepEqual(searchDossiers(PEOPLE, "  ").dossiers, []);
  });

  it("drops request words and place names, keeps what to look for", () => {
    assert.deepEqual(searchTerms("Tôi muốn tuyển xây dựng"), ["xây", "dựng"]);
    assert.deepEqual(searchTerms("tìm bên source người làm sale"), ["sale"]);
  });

  it("matches short keywords as whole words only", () => {
    const people = [
      person("a", "Nguyễn Văn Phú", { title: "TGĐ", sector: "Đất công nghiệp", personal_note: "Thích Kitchen Smith" }),
      person("b", "Trần Văn IT", { title: "Trưởng phòng IT" }),
      person("c", "Lê Hà", { title: "Chuyên viên it/cntt" }),
    ];
    assert.deepEqual(searchDossiers(people, "IT").dossiers.map((item) => item.id).sort(), ["b", "c"]);
  });
});

describe("mergeSearches", () => {
  it("puts full matches of any search first, each person once", () => {
    const merged = mergeSearches(
      [
        { items: ["a", "b"], exact: false },
        { items: ["c", "a"], exact: true },
        { items: ["d"], exact: true },
      ],
      (item) => item,
    );
    assert.deepEqual(merged, { items: ["c", "a", "d"], exact: true });
    assert.deepEqual(mergeSearches([{ items: ["a"], exact: false }, { items: ["a", "b"], exact: false }], (item) => item), {
      items: ["a", "b"],
      exact: false,
    });
  });
});

