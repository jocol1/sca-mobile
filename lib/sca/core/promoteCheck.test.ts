import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { promoteByDefault, promoteIssues } from "./promoteCheck";
import { scoreDirectoryQuality } from "./quality";

const quality = (row: Parameters<typeof scoreDirectoryQuality>[0]) => scoreDirectoryQuality(row);

describe("convert to Smart: data check", () => {
  it("passes a complete contact with no issues", () => {
    const issues = promoteIssues({
      quality: quality({ full_name: "Nguyễn Văn A", phone: "0901234567" }),
      alreadySmart: false,
      suspectedDup: false,
      sameNameSmart: false,
    });
    assert.deepEqual(issues, []);
    assert.equal(promoteByDefault(issues), true);
  });

  it("blocks missing names, pending duplicates and contacts already in Smart", () => {
    const noName = promoteIssues({ quality: quality({ phone: "0901234567" }), alreadySmart: false, suspectedDup: false, sameNameSmart: false });
    assert.deepEqual(noName, ["missing_name"]);
    assert.equal(promoteByDefault(noName), false);
    assert.equal(promoteByDefault(promoteIssues({ quality: quality({ full_name: "A" }), alreadySmart: false, suspectedDup: true, sameNameSmart: false })), false);
    const smart = promoteIssues({ quality: quality({ full_name: "A", email: "a@b.vn" }), alreadySmart: true, suspectedDup: false, sameNameSmart: true });
    assert.deepEqual(smart, ["already_smart"], "same name is not repeated for the contact's own dossier");
  });

  it("only warns for missing contact info, bad format, or a same-name Smart dossier", () => {
    const issues = promoteIssues({ quality: quality({ full_name: "A", email: "sai-email" }), alreadySmart: false, suspectedDup: false, sameNameSmart: true });
    assert.deepEqual(issues, ["bad_format", "same_name_smart"]);
    assert.equal(promoteByDefault(issues), true);
  });
});
