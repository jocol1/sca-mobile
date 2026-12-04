import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { ScaDossier } from "../types";
import {
  advisorPlanUserMessage,
  councilPlanUserMessage,
  parseAdvisorAfter,
  parseAdvisorIds,
  parseAdvisorPicks,
  parseAdvisorPlan,
  parseAdvisorSteps,
  readAdvisorNotes,
  readAdvisorSteps,
  readCouncilAnalyses,
} from "./advisorCounsel";
import { advisorById } from "./advisors";

const dossier: ScaDossier = {
  id: "d1",
  displayName: "Ông A",
  sourceText: "",
  fields: [{ key: "motive", value: "Giữ quỹ đất", kind: "fact", excerpt: "" }],
  createdAt: "2026-11-01T00:00:00Z",
};

describe("AI Quân Sư parsing", () => {
  it("always returns 5 steps, clamps confidence and drops broken entries", () => {
    const raw = `\`\`\`json
{"steps":[{"found":["Giữ quỹ đất",""],"insight":"Sợ mất quỹ đất","confidence":140,"sources":["Động cơ & lợi ích"]},"hỏng",{"insight":"Chưa rõ","confidence":"-5"}]}
\`\`\``;
    const steps = parseAdvisorSteps(raw);
    assert.ok(steps);
    assert.equal(steps.length, 5);
    assert.deepEqual(steps[0], { found: ["Giữ quỹ đất"], insight: "Sợ mất quỹ đất", confidence: 100, sources: ["Động cơ & lợi ích"] });
    assert.deepEqual(steps[1], { found: [], insight: "", confidence: 0, sources: [] });
    assert.equal(steps[2].confidence, 0);
    assert.equal(steps[4].insight, "");
  });

  it("rejects output with nothing usable", () => {
    assert.equal(parseAdvisorSteps("không phải json"), null);
    assert.equal(parseAdvisorSteps('{"steps":[{"insight":""}]}'), null);
    assert.equal(parseAdvisorPlan('{"summary":"","approach":[]}'), null);
  });

  it("reads a bare steps array and a reply cut off mid-array", () => {
    const bare = parseAdvisorSteps('[{"found":["Chủ tịch"],"insight":"Đang ở thế quyết định","confidence":80,"sources":["Hồ sơ nhân vật"]}]');
    assert.equal(bare?.[0].insight, "Đang ở thế quyết định");
    assert.equal(bare?.length, 5);
    const cut = parseAdvisorSteps(
      '[{"found":["Quỹ đất"],"insight":"Giữ quỹ đất","confidence":70,"sources":["Động cơ & lợi ích"]},{"insight":"Nửa',
    );
    assert.equal(cut?.[0].insight, "Giữ quỹ đất");
    assert.equal(cut?.[1].insight, "Nửa");
  });

  it("reads a plan with safe defaults", () => {
    const plan = parseAdvisorPlan('{"summary":"Tạo an tâm trước","approach":["Gặp riêng"],"avoid":"x"}');
    assert.deepEqual(plan, { summary: "Tạo an tâm trước", approach: ["Gặp riêng"], talkPoints: [], avoid: [], nextQuestions: [] });
  });

  it("keeps at most 3 known, distinct advisor picks", () => {
    const picks = parseAdvisorPicks(
      JSON.stringify({
        picks: [
          { advisorId: "gia_hu", reason: "Hay lo rủi ro" },
          { advisorId: "nope", reason: "x" },
          { advisorId: "gia_hu", reason: "trùng" },
          { advisorId: "ton_quyen", reason: "" },
          { advisorId: "truong_luong", reason: "" },
          { advisorId: "han_tin", reason: "" },
        ],
      }),
    );
    assert.deepEqual(
      picks.map((pick) => pick.advisorId),
      ["gia_hu", "ton_quyen", "truong_luong"],
    );
  });

  it("pads request steps and notes to 5 and puts user notes in the plan prompt", () => {
    assert.equal(readAdvisorSteps(null).length, 5);
    assert.deepEqual(readAdvisorNotes(["  a  ", 3]), ["a", "", "", "", ""]);
    const advisor = advisorById("gia_hu");
    assert.ok(advisor);
    const message = advisorPlanUserMessage(dossier, advisor, readAdvisorSteps([]), ["Đã xác minh: sợ mất quỹ đất"], "[tài liệu liên quan]\n- Báo");
    assert.ok(message.includes("Người dùng bổ sung: Đã xác minh: sợ mất quỹ đất"));
    assert.ok(message.includes("1. Người này sợ mất điều gì nhất?"));
    assert.ok(message.includes("[tài liệu liên quan]"));
  });

  it("keeps 2–3 distinct known advisors for a council", () => {
    assert.throws(() => parseAdvisorIds(["gia_hu"]));
    assert.deepEqual(parseAdvisorIds(["gia_hu", "ton_quyen", "gia_hu", "han_tin", "nope"]), ["gia_hu", "ton_quyen", "han_tin"]);
  });

  it("reads council analyses in the requested order and puts both names in the synthesis prompt", () => {
    const steps = readAdvisorSteps([{ found: ["Quỹ đất"], insight: "Sợ mất đất", confidence: 80, sources: [] }]);
    const analyses = readCouncilAnalyses(
      [
        { advisorId: "ton_quyen", steps },
        { advisorId: "gia_hu", steps },
      ],
      ["gia_hu", "ton_quyen"],
    );
    assert.deepEqual(
      analyses.map((item) => item.advisorId),
      ["gia_hu", "ton_quyen"],
    );
    const message = councilPlanUserMessage(dossier, analyses);
    assert.ok(message.includes("Giả Hủ"));
    assert.ok(message.includes("Tôn Quyền"));
    assert.ok(message.includes("Sợ mất đất"));
  });

  it("parses an after-meeting debrief and drops empty ones", () => {
    const after = parseAdvisorAfter('{"summary":"Ông A hẹn gửi bảng đất","learned":["Thích gặp riêng"],"next":["Gửi đề xuất"],"historyLine":"Hẹn gửi bảng đất"}');
    assert.equal(after?.summary, "Ông A hẹn gửi bảng đất");
    assert.equal(after?.historyLine, "Hẹn gửi bảng đất");
    assert.equal(parseAdvisorAfter('{"summary":""}'), null);
  });
});
