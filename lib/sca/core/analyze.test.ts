import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { SCA_FIELD_TAB, SCA_PROPOSABLE_KEYS, SCA_REVIEW_TABS, SCA_TAB_MODE } from "../constants";
import { everyFieldHasInputSpec } from "../fieldInput";
import { SCA_FIELD_KEYS, type ScaAiAnalysis, type ScaDossier, type ScaSavedField } from "../types";
import { applyProposals, dossierForAnalysis, parseAnalysis, parseAnalyzeExtra, parseAnalyzeItemIds, readStoredAnalysis, SCA_ANALYZE_PROMPT, scaAnalyzePrompt } from "./analyze";
import { tabAfterLibraryAnalyze } from "./strategyPlan";
import { tabForField } from "./parseDraft";

const fact = (key: ScaSavedField["key"], value: string): ScaSavedField => ({ key, value, kind: "fact", excerpt: "" });

describe("8 tabs", () => {
  it("are the agreed tabs in order, each with a mode", () => {
    assert.deepEqual(SCA_REVIEW_TABS, [
      "profile", "personality", "motive", "relations", "history", "strategy", "counsel", "library",
    ]);
    assert.equal(SCA_TAB_MODE.counsel, "auto");
    assert.equal(SCA_TAB_MODE.profile, "input");
    assert.equal(SCA_TAB_MODE.history, "input");
    assert.equal(SCA_TAB_MODE.library, "input");
  });

  it("put every field in a tab with an input spec; old keys moved without loss", () => {
    for (const key of SCA_FIELD_KEYS) assert.ok(SCA_FIELD_TAB[key], key);
    assert.ok(everyFieldHasInputSpec());
    assert.equal(tabForField("opportunity"), "strategy");
    assert.equal(tabForField("counsel"), "strategy");
    for (const key of ["approver", "respected", "advisor", "aligned", "introducer", "rival", "trusted"] as const) {
      assert.equal(tabForField(key), "relations", key);
    }
  });

  it("only lets AI propose for AI + user tabs", () => {
    for (const key of SCA_PROPOSABLE_KEYS) {
      if (key === "life_event") continue;
      assert.equal(SCA_TAB_MODE[SCA_FIELD_TAB[key]], "assisted", key);
    }
    assert.ok(!SCA_PROPOSABLE_KEYS.includes("full_name"));
    assert.ok(!SCA_PROPOSABLE_KEYS.includes("interaction"));
    assert.ok(!SCA_PROPOSABLE_KEYS.includes("partner"));
    assert.ok(!SCA_PROPOSABLE_KEYS.includes("strategy"));
    assert.ok(!SCA_PROPOSABLE_KEYS.includes("thinking"));
    assert.ok(SCA_PROPOSABLE_KEYS.includes("communication"));
    assert.ok(SCA_PROPOSABLE_KEYS.includes("psych_shift"));
    assert.ok(SCA_PROPOSABLE_KEYS.includes("life_event"));
    assert.match(SCA_ANALYZE_PROMPT, /life_event/);
    assert.match(SCA_ANALYZE_PROMPT, /"key":"communication"/);
    assert.doesNotMatch(SCA_ANALYZE_PROMPT, /"key":"thinking"/);
    assert.match(SCA_ANALYZE_PROMPT, /strategyPlan/);
    assert.match(SCA_ANALYZE_PROMPT, /Quyền lực/);
    assert.match(SCA_ANALYZE_PROMPT, /từ hôm nay trở đi/);
    assert.match(SCA_ANALYZE_PROMPT, /không bắt buộc sinh nhật/);
    assert.match(SCA_ANALYZE_PROMPT, /đoạn phân tích/);
    assert.match(SCA_ANALYZE_PROMPT, /nên giao tiếp với họ/);
    assert.match(scaAnalyzePrompt(new Date("2026-11-04T03:00:00Z")), /04\/11\/2026/);
  });
});

describe("parseAnalysis", () => {
  const fields = [fact("full_name", "Ông A"), fact("motive", "Mở rộng quỹ đất")];

  it("keeps approvable, new proposals and caps the written parts", () => {
    const raw = JSON.stringify({
      proposals: [
        { key: "decision_style", value: "Tư duy dài hạn", reason: "nói về 10 năm tới" },
        { key: "thinking", value: "nên bị lọc" },
        { key: "psych_shift", value: "Từ dè dặt sang cởi mở" },
        { key: "life_event", value: "Ngày: 23/05/2021\nĐược bổ nhiệm Phó TGĐ" },
        { key: "life_event", value: "Ngày: 12/03/2024\nPhát biểu hội nghị pháp chế" },
        { key: "motive", value: "Người này theo đuổi quyền lực và địa vị" },
        { key: "full_name", value: "Ông B" },
        { key: "motive", value: "mở rộng quỹ đất" },
        { key: "decision_style", value: "Tư duy dài hạn" },
        { key: "nope", value: "x" },
      ],
      strengthLimits: { strengths: ["Quan hệ rộng", ""], risks: "không phải mảng" },
      counsel: { summary: "Tóm tắt", options: [{ title: "Gặp qua anh B", steps: ["Gọi anh B"], when: "Tuần này" }, { title: "" }] },
      strategyPlan: { goals: ["maintain", "nope"], status: "met", actions: [{ title: "Gửi hồ sơ", kind: "task", date: "10/11/2026" }, { title: "" }] },
    });
    const result = parseAnalysis(raw, fields, "2026-10-21T00:00:00Z", new Date("2026-11-04T03:00:00Z"));
    assert.ok(result);
    assert.deepEqual(result.proposals, [
      { id: "p1", key: "decision_style", value: "Tư duy dài hạn", reason: "nói về 10 năm tới" },
      { id: "p2", key: "psych_shift", value: "Từ dè dặt sang cởi mở", reason: "" },
      { id: "p3", key: "life_event", value: "Ngày: 23/05/2021\nĐược bổ nhiệm Phó TGĐ", reason: "" },
      { id: "p4", key: "life_event", value: "Ngày: 12/03/2024\nPhát biểu hội nghị pháp chế", reason: "" },
      { id: "p5", key: "motive", value: "Địa vị", reason: "" },
    ]);
    assert.deepEqual(result.strengthLimits, { strengths: ["Quan hệ rộng"], dependencies: [], limits: [], risks: [] });
    assert.equal(result.counsel.options.length, 1);
    assert.equal(result.counsel.summary, "Tóm tắt");
    assert.deepEqual(result.strategyPlan.goals, ["maintain"]);
    assert.equal(result.strategyPlan.status, "met");
    assert.deepEqual(result.strategyPlan.actions, [{ title: "Gửi hồ sơ", kind: "task", date: "10/11/2026" }]);
    assert.equal(tabAfterLibraryAnalyze(result), "personality");
  });

  it("rolls a past 8/3 in the plan to the next Women's Day, even if analysis is old", () => {
    const now = new Date("2026-11-04T03:00:00Z");
    const raw = JSON.stringify({
      proposals: [],
      strategyPlan: {
        goals: ["maintain"],
        actions: [{ title: "Gửi lời chúc mừng nhân dịp lễ/sinh nhật (08/03)", kind: "task", date: "08/03/2025" }],
      },
    });
    const result = parseAnalysis(raw, fields, "2025-03-08T00:00:00Z", now);
    assert.equal(result?.strategyPlan.actions[0]?.date, "08/03/2027");
    const stored = readStoredAnalysis(
      {
        generatedAt: "2025-03-08T00:00:00Z",
        proposals: [],
        strengthLimits: {},
        counsel: {},
        strategyPlan: { goals: [], customGoal: "", status: "", weGive: "", theyGive: "", actions: [{ title: "Hẹn cafe", kind: "event", date: "20/10/2026" }] },
      },
      now,
    );
    assert.equal(stored?.strategyPlan.actions[0]?.date, "20/10/2027");
  });

  it("reads the extra info with the dossier, only when given", () => {
    const dossier: ScaDossier = {
      id: "d1",
      displayName: "A Phú",
      sourceText: "Gặp ở hội thảo",
      createdAt: "2026-10-01T00:00:00Z",
      fields: [{ key: "alias", value: "A Phú", kind: "fact", excerpt: "" }],
    };
    assert.doesNotMatch(dossierForAnalysis(dossier), /\[thông tin thêm\]/);
    assert.match(dossierForAnalysis(dossier, "  Đang cần vốn  "), /\[ghi chép gốc\]\nGặp ở hội thảo\n\[thông tin thêm\]\nĐang cần vốn$/);
    assert.match(dossierForAnalysis(dossier, "", "[tài liệu liên quan]\n- Báo"), /\[tài liệu liên quan\]/);
    // picked documents on their own: neither the fields nor the original notes reach the AI
    const only = dossierForAnalysis(dossier, undefined, "[tài liệu liên quan]\n- Báo", true);
    assert.match(only, /\[tài liệu liên quan\]\n- Báo/);
    assert.doesNotMatch(only, /\[ghi chép gốc\]|Gặp ở hội thảo/);
    assert.equal(parseAnalyzeExtra(undefined), "");
    assert.equal(parseAnalyzeExtra("  x "), "x");
    assert.throws(() => parseAnalyzeExtra(5), /chưa hợp lệ/);
    assert.throws(() => parseAnalyzeExtra("a".repeat(4001)), /tối đa/);
    assert.deepEqual(parseAnalyzeItemIds(["  abcdefgh-ijkl  ", "abcdefgh-ijkl"]), ["abcdefgh-ijkl"]);
    assert.equal(parseAnalyzeItemIds(undefined), undefined);
    assert.throws(() => parseAnalyzeItemIds([]), /ít nhất/);
  });

  it("returns null for a reply that is not JSON, and reads stored data safely", () => {
    assert.equal(parseAnalysis("xin lỗi", fields, "t"), null);
    assert.equal(readStoredAnalysis({ nope: true }), null);
    assert.equal(readStoredAnalysis(null), null);
    const old = readStoredAnalysis({ generatedAt: "t", proposals: [], strengthLimits: {}, counsel: {} });
    assert.ok(old);
    assert.deepEqual(old.strategyPlan.actions, []);
    assert.equal(
      tabAfterLibraryAnalyze({
        generatedAt: "t",
        proposals: [],
        strengthLimits: { strengths: [], dependencies: [], limits: [], risks: [] },
        counsel: { summary: "", options: [], avoid: [], nextQuestions: [] },
        strategyPlan: { goals: [], customGoal: "", status: "", weGive: "", theyGive: "", actions: [{ title: "Gặp lại", kind: "event", date: "" }] },
      }),
      "strategy",
    );
  });
});

describe("applyProposals", () => {
  const analysis: ScaAiAnalysis = {
    generatedAt: "t",
    proposals: [
      { id: "p1", key: "thinking", value: "Tư duy dài hạn", reason: "" },
      { id: "p2", key: "motive", value: "Danh tiếng", reason: "" },
      { id: "p3", key: "driver", value: "Sợ mất thị phần", reason: "" },
    ],
    strengthLimits: { strengths: [], dependencies: [], limits: [], risks: [] },
    counsel: { summary: "", options: [], avoid: [], nextQuestions: [] },
    strategyPlan: { goals: [], customGoal: "", status: "", weGive: "", theyGive: "", actions: [] },
  };

  it("fills, appends edited values, drops decided proposals, keeps the rest", () => {
    const fields = [fact("full_name", "Ông A"), fact("motive", "Tiền"), fact("above", "HĐQT")];
    const result = applyProposals(fields, analysis, { accept: [{ id: "p1" }, { id: "p2", value: "Danh tiếng gia đình" }], reject: ["p9"] });
    const value = (key: string) => result.fields.find((field) => field.key === key)?.value;
    assert.equal(value("thinking"), "Tư duy dài hạn");
    assert.equal(value("motive"), "Tiền\nDanh tiếng gia đình");
    assert.equal(value("full_name"), "Ông A");
    assert.equal(value("above"), "HĐQT", "legacy keys without an input survive");
    assert.deepEqual(result.analysis.proposals.map((proposal) => proposal.id), ["p3"]);
  });

  it("rejecting only removes the proposal", () => {
    const result = applyProposals([fact("full_name", "Ông A")], analysis, { accept: [], reject: ["p3"] });
    assert.equal(result.added, 0);
    assert.deepEqual(result.analysis.proposals.map((proposal) => proposal.id), ["p1", "p2"]);
  });

  it("adds a new row for each accepted life event", () => {
    const events: ScaAiAnalysis = {
      ...analysis,
      proposals: [
        { id: "e1", key: "life_event", value: "Ngày: 23/05/2021\nPhó TGĐ", reason: "" },
        { id: "e2", key: "life_event", value: "Ngày: 12/03/2024\nHội nghị", reason: "" },
      ],
    };
    const result = applyProposals([fact("full_name", "Ông A")], events, { accept: [{ id: "e1" }, { id: "e2" }], reject: [] });
    assert.deepEqual(
      result.fields.filter((field) => field.key === "life_event").map((field) => field.value),
      ["Ngày: 23/05/2021\nPhó TGĐ", "Ngày: 12/03/2024\nHội nghị"],
    );
  });
});

describe("applyProposals with saved life events", () => {
  it("keeps every one when a new event is accepted", () => {
    const events = ["Ngày: 01/12/2026\nĂn trưa", "Ngày: 15/10/2026\nNhận giải"];
    const added = "Ngày: 05/09/2026\nHội nghị";
    const analysis: ScaAiAnalysis = {
      generatedAt: "t",
      proposals: [{ id: "e", key: "life_event", value: added, reason: "" }],
      strengthLimits: { strengths: [], dependencies: [], limits: [], risks: [] },
      counsel: { summary: "", options: [], avoid: [], nextQuestions: [] },
      strategyPlan: { goals: [], customGoal: "", status: "", weGive: "", theyGive: "", actions: [] },
    };
    const result = applyProposals(events.map((value) => fact("life_event", value)), analysis, { accept: [{ id: "e" }], reject: [] });
    assert.deepEqual(
      result.fields.filter((field) => field.key === "life_event").map((field) => field.value),
      [...events, added],
    );
  });
});
