import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { demoExtractFields, demoListDossiers, demoSaveDossier, demoSetFavorite, demoSetPinned, isDemoLogin, setDemoMode } from "./demo";
import { TAB_KEYS } from "./tabFields";
import { SCA_TAB_IDS } from "./types";

describe("demo login", () => {
  it("accepts admin / 123 only", () => {
    assert.equal(isDemoLogin("admin", "123"), true);
    assert.equal(isDemoLogin(" Admin ", "123"), true);
    assert.equal(isDemoLogin("admin", "wrong"), false);
    assert.equal(isDemoLogin("other", "123"), false);
  });
});

describe("demo store", () => {
  it("lists seed then saves and stars", () => {
    setDemoMode(true);
    assert.equal(demoListDossiers().length, 2);
    const created = demoSaveDossier({
      sourceText: "Lê Minh",
      fields: [{ key: "full_name", value: "Lê Minh", kind: "fact", excerpt: "Lê Minh" }],
    });
    assert.equal(demoListDossiers()[0].id, created.id);
    demoSetFavorite(created.id, true);
    assert.equal(demoListDossiers()[0].isFavorite, true);
    demoSetPinned(created.id, true);
    assert.ok(demoListDossiers()[0].pinnedAt);
    setDemoMode(false);
    assert.equal(demoListDossiers().length, 2);
  });

  it("fills every dossier tab on the seed people", () => {
    setDemoMode(true);
    for (const person of demoListDossiers()) {
      for (const tab of SCA_TAB_IDS) {
        const keys = new Set(TAB_KEYS[tab]);
        assert.ok(
          person.fields.some((field) => keys.has(field.key) && field.value.trim()),
          `${person.displayName} ${tab}`,
        );
      }
    }
    setDemoMode(false);
  });

  it("extracts name and phone from a note", () => {
    const fields = demoExtractFields("Phạm Hoa\nSĐT 0987654321");
    assert.equal(fields.find((field) => field.key === "full_name")?.value, "Phạm Hoa");
    assert.equal(fields.find((field) => field.key === "phone")?.value, "0987654321");
  });
});
