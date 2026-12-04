import assert from "node:assert/strict";
import { test } from "node:test";
import { deriveDataStatus, isQualitySuggested, scoreDirectoryQuality } from "./quality";
import { evaluatePromoteRow, rowMatchesWorkspaceChip } from "./workspace";

test("quality needs a name and a phone or email", () => {
  const incomplete = scoreDirectoryQuality({ full_name: "A", company: "ABC" });
  assert.equal(incomplete.complete, false);
  const complete = scoreDirectoryQuality({
    nickname: "A Phú",
    phone: "0901234567",
    source_kind: "manual",
    updated_at: "2026-10-21T00:00:00Z",
  });
  assert.equal(complete.complete, true);
  assert.equal(complete.hasName, true);
  assert.equal(complete.hasPhoneOrEmail, true);
});

test("bad phone or email fails format without blocking missing contact", () => {
  const bad = scoreDirectoryQuality({ full_name: "A", phone: "12", email: "not-an-email" });
  assert.equal(bad.formatOk, false);
  assert.equal(bad.complete, false);
});

test("data status prefers discarded and suspected dup over valid", () => {
  const quality = scoreDirectoryQuality({ nickname: "A", phone: "0901234567" });
  assert.equal(deriveDataStatus({ quality, archived: true }), "discarded");
  assert.equal(deriveDataStatus({ quality, suspectedDup: true }), "suspected_dup");
  assert.equal(deriveDataStatus({ quality }), "valid");
  assert.equal(deriveDataStatus({ quality: scoreDirectoryQuality({ company: "ABC" }) }), "needs_data");
  assert.equal(deriveDataStatus({ quality: scoreDirectoryQuality({}) }), "unprocessed");
});

test("suggested chip is data quality, not a person score", () => {
  const quality = scoreDirectoryQuality({ nickname: "A", phone: "0901234567" });
  assert.equal(isQualitySuggested({ quality, strategy: "source" }), true);
  assert.equal(isQualitySuggested({ quality, strategy: "smart_active" }), false);
  assert.equal(isQualitySuggested({ quality, strategy: "source", suspectedDup: true }), false);
});

test("workspace chips split junk vs suggested vs already smart", () => {
  const quality = scoreDirectoryQuality({ nickname: "A", phone: "0901234567" });
  const source = { strategy: "source" as const, quality, suspectedDup: false, archived: false };
  const smart = { ...source, strategy: "smart_active" as const };
  assert.equal(rowMatchesWorkspaceChip("unselected", source), true);
  assert.equal(rowMatchesWorkspaceChip("unselected", smart), false);
  assert.equal(rowMatchesWorkspaceChip("suggested", source), true);
  assert.equal(rowMatchesWorkspaceChip("smart", smart), true);
  assert.equal(rowMatchesWorkspaceChip("smart", source), false);
});

test("promote reuses active smart, reactivates archived, blocks missing identity and pending dups", () => {
  assert.equal(
    evaluatePromoteRow({ hasRow: true, hasIdentity: true, pendingDup: false, strategy: "smart_active", hasDossier: true }),
    "reuse",
  );
  assert.equal(
    evaluatePromoteRow({ hasRow: true, hasIdentity: true, pendingDup: true, strategy: "smart_archived", hasDossier: true }),
    "reactivate",
  );
  assert.equal(
    evaluatePromoteRow({ hasRow: true, hasIdentity: false, pendingDup: false, strategy: null, hasDossier: false }),
    "need_identity",
  );
  assert.equal(
    evaluatePromoteRow({ hasRow: true, hasIdentity: true, pendingDup: true, strategy: null, hasDossier: false }),
    "pending_dup",
  );
  assert.equal(
    evaluatePromoteRow({ hasRow: false, hasIdentity: false, pendingDup: false, strategy: null, hasDossier: false }),
    "not_found",
  );
  assert.equal(
    evaluatePromoteRow({ hasRow: true, hasIdentity: true, pendingDup: false, strategy: null, hasDossier: false }),
    "create",
  );
});
