import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  isBlockingIssue,
  issuesForDossier,
  promoteByDefault,
  scoreDossierQuality,
  suspectedDuplicate,
} from "./promoteCheck.ts";
import type { ScaDossier } from "./types.ts";

function dossier(
  id: string,
  stage: "source" | "smart",
  fields: { key: string; value: string }[],
  displayName = "X",
): ScaDossier {
  return {
    id,
    displayName,
    sourceText: displayName,
    fields: fields.map((f) => ({ ...f, kind: "fact" as const, excerpt: f.value })),
    createdAt: "2026-10-21T00:00:00.000Z",
    archivedAt: null,
    stage,
  };
}

describe("promoteCheck (mobile)", () => {
  it("blocks missing name and suspected phone dup", () => {
    const a = dossier("1", "source", [{ key: "phone", value: "0901234567" }], "");
    const b = dossier("2", "source", [
      { key: "full_name", value: "Lan" },
      { key: "phone", value: "0901234567" },
    ]);
    assert.equal(scoreDossierQuality(a).hasName, false);
    assert.equal(suspectedDuplicate(a, [a, b]), true);
    const issues = issuesForDossier(a, [a, b]);
    assert.ok(issues.includes("missing_name"));
    assert.ok(issues.includes("dup"));
    assert.equal(promoteByDefault(issues), false);
  });

  it("allows promote when name+phone ok and unique", () => {
    const a = dossier("1", "source", [
      { key: "full_name", value: "Nguyễn Văn An" },
      { key: "phone", value: "0901234567" },
    ]);
    const issues = issuesForDossier(a, [a]);
    assert.deepEqual(issues.filter(isBlockingIssue), []);
    assert.equal(promoteByDefault(issues), true);
  });

  it("warns same name smart without blocking if no other blocks", () => {
    const source = dossier("1", "source", [
      { key: "full_name", value: "Nguyễn Văn An" },
      { key: "phone", value: "0901111222" },
    ]);
    const smart = dossier(
      "2",
      "smart",
      [
        { key: "full_name", value: "Nguyễn Văn An" },
        { key: "phone", value: "0909999888" },
      ],
      "Nguyễn Văn An",
    );
    const issues = issuesForDossier(source, [source, smart]);
    assert.ok(issues.includes("same_name_smart"));
    assert.equal(promoteByDefault(issues), true);
  });
});
