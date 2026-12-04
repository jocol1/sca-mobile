import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { applyStrategySuggestion, readStrategyPlan, strategyPlanPreview, suggestActionsFromAnalysis, suggestActionsFromFields, tabAfterLibraryAnalyze, writeStrategyPlan } from "./strategyPlan";

describe("strategyPlan", () => {
  it("round-trips a living plan", () => {
    const stored = writeStrategyPlan({
      v: 1,
      goals: ["business"],
      customGoal: "",
      status: "met",
      weGive: "hỗ trợ",
      theyGive: "giới thiệu",
      actions: [{ id: "a1", title: "Gửi tài liệu", kind: "task", date: "20/10/2026", status: "done" }],
    });
    const plan = readStrategyPlan(stored);
    assert.deepEqual(plan.goals, ["business"]);
    assert.equal(plan.status, "met");
    assert.equal(plan.actions[0]?.title, "Gửi tài liệu");
  });

  it("keeps older free text as a custom goal", () => {
    assert.equal(readStrategyPlan("Tiếp cận qua anh Minh").customGoal, "Tiếp cận qua anh Minh");
  });

  it("summarizes a living plan instead of dumping JSON", () => {
    const stored = writeStrategyPlan({
      v: 1,
      goals: [],
      customGoal: "",
      status: "close",
      weGive: "",
      theyGive: "",
      actions: [],
    });
    assert.match(stored, /^\{/);
    assert.equal(
      strategyPlanPreview(stored, {
        goal: (id) => id,
        status: (id) => ({ new: "Mới quen", met: "Đã gặp gỡ", cooperating: "Đang hợp tác", close: "Thân thiết / lâu dài" })[id],
        actions: (count) => `${count} việc`,
      }),
      "Thân thiết / lâu dài",
    );
    assert.equal(strategyPlanPreview("", { goal: (id) => id, status: (id) => id, actions: (count) => String(count) }), "");
  });

  it("takes at most three distinct action lines", () => {
    const titles = suggestActionsFromFields([
      { key: "opportunity", value: "Gửi tài liệu giới thiệu\nHẹn gặp trao đổi\nGửi tài liệu giới thiệu" },
      { key: "counsel", value: "Kết nối thêm đối tác" },
    ]);
    assert.deepEqual(titles, ["Gửi tài liệu giới thiệu", "Hẹn gặp trao đổi", "Kết nối thêm đối tác"]);
  });

  it("prefers AI plan actions then leftover field lines, and applies empty direction", () => {
    const now = new Date("2026-11-04T03:00:00Z");
    const plan = readStrategyPlan("", now);
    const suggestions = suggestActionsFromAnalysis(
      plan,
      [{ key: "opportunity", value: "Gửi tài liệu giới thiệu\nHẹn gặp trao đổi" }],
      { actions: [{ title: "Gọi xác nhận", kind: "task", date: "05/11/2026" }] },
      now,
    );
    assert.equal(suggestions[0]?.title, "Gọi xác nhận");
    assert.ok(suggestions.some((item) => item.title === "Gửi tài liệu giới thiệu"));
    const next = applyStrategySuggestion(plan, {
      goals: ["maintain"],
      customGoal: "",
      status: "met",
      actions: [{ title: "Gọi xác nhận", kind: "task", date: "05/11/2026" }],
    });
    assert.deepEqual(next.goals, ["maintain"]);
    assert.equal(next.status, "met");
    assert.equal(next.actions[0]?.title, "Gọi xác nhận");
  });

  it("rolls a past Women's Day on a todo to the next 8/3, not a birthday", () => {
    const now = new Date("2026-11-04T03:00:00Z");
    const stored = writeStrategyPlan({
      v: 1,
      goals: ["maintain"],
      customGoal: "",
      status: "met",
      weGive: "",
      theyGive: "",
      actions: [
        { id: "a1", title: "Gửi lời chúc mừng nhân dịp lễ/sinh nhật (08/03)", kind: "task", date: "08/03/2025", status: "todo" },
        { id: "a2", title: "Hẹn cafe", kind: "event", date: "20/10/2026", status: "todo" },
      ],
    });
    const plan = readStrategyPlan(stored, now);
    assert.equal(plan.actions[0]?.date, "08/03/2027");
    assert.equal(plan.actions[1]?.date, "20/10/2027");
    const suggestions = suggestActionsFromAnalysis(
      readStrategyPlan(""),
      [{ key: "birth_date", value: "15/12/1990" }],
      { actions: [{ title: "Chúc sinh nhật", kind: "task", date: "" }] },
      now,
    );
    assert.equal(suggestions[0]?.date, "15/12/2026");
  });
});
