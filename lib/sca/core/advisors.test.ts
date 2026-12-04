import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { advisorById, isAdvisorId, SCA_ADVISOR_IDS, SCA_ADVISORS, searchAdvisors } from "./advisors";

describe("12 quân sư", () => {
  it("are 12 distinct advisors, 6 per group, each with 5 questions, in id order", () => {
    assert.equal(SCA_ADVISORS.length, 12);
    assert.deepEqual(
      SCA_ADVISORS.map((advisor) => advisor.id),
      [...SCA_ADVISOR_IDS],
    );
    assert.equal(new Set(SCA_ADVISORS.map((advisor) => advisor.name)).size, 12);
    assert.equal(SCA_ADVISORS.filter((advisor) => advisor.group === "I").length, 6);
    for (const advisor of SCA_ADVISORS) {
      assert.equal(advisor.questions.length, 5, advisor.id);
      assert.ok(advisor.questions.every((question) => question.endsWith("?")), advisor.id);
      assert.equal(advisor.flow.split("→").length, 5, advisor.id);
    }
  });

  it("finds advisors by id and by accent-free search", () => {
    assert.equal(advisorById("gia_hu")?.name, "Giả Hủ");
    assert.equal(isAdvisorId("nope"), false);
    assert.deepEqual(
      searchAdvisors("gia hu").map((advisor) => advisor.id),
      ["gia_hu"],
    );
    assert.ok(searchAdvisors("lien minh").some((advisor) => advisor.id === "ton_quyen"));
    assert.equal(searchAdvisors("  ").length, 12);
  });
});
