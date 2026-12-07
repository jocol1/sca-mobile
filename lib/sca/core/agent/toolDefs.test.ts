import assert from "node:assert/strict";
import { test } from "node:test";
import { SCA_TOOL_SCHEMAS } from "../../vendor/toolCatalog";
import type { ScaAgentProposal } from "../../vendor/agentTypes";
import type { ScaDossier } from "../../types";
import { proposalPreview } from "./proposalPreview";
import { SCA_AGENT_WRITE_TOOLS, SCA_READ_TOOLS, isScaAgentWriteTool, isScaReadTool, scaAgentTools } from "./toolDefs";

const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;
const ID_A = "669ceb71-28cb-452a-a645-31f8587d824a";
const ID_B = "b476f253-1ba5-4bfa-aafe-7a38424f2379";

/** One call per write tool, shaped the way the agent is told to call it. */
const SAMPLE_ARGS: Record<(typeof SCA_AGENT_WRITE_TOOLS)[number], Record<string, unknown>> = {
  update_smart_profile: { dossier_id: ID_A, fields: { full_name: "Lý Thanh Cần", experience: "Dạy vật lý ở trường DTNT Bạc Liêu" } },
  create_smart_person: { fields: { alias: "Anh Nam", phone: "0901234567" } },
  set_smart_favorite: { dossier_id: ID_A, favorite: true },
  merge_smart_profiles: { keep_id: ID_A, drop_id: ID_B },
  promote_to_smart: { source: "external", source_ref: ID_B },
  demote_from_smart: { dossier_id: ID_A },
  create_contact: { full_name: "Nguyễn Văn A", company: "ABC" },
  update_contact: { source: "external", source_ref: ID_B, phone: "0988" },
  delete_contact: { source: "external", source_ref: ID_B },
  set_contact_visibility: { source: "external", source_ref: ID_B, visibility: "company" },
  add_tags: { source: "external", source_ref: ID_B, tags: ["Giáo dục"] },
  set_notes: { source: "external", source_ref: ID_B, notes: "gặp ở hội thảo" },
  create_contact_note: { source: "external", source_ref: ID_B, title: "Hội thảo", content: "Quan tâm đất nền" },
  create_personal_note: { title: "Điểm chung Nam và Lan", content: "Cùng công ty TNG, đều quen A Phú" },
  add_group_members: { group_id: ID_A, members: [{ source: "external", source_ref: ID_B }] },
  create_relation: { from: { source: "external", source_ref: ID_A }, to: { source: "external", source_ref: ID_B }, relation_type: "friend" },
  delete_relation: { id: ID_A },
  create_follow_up: { source: "external", source_ref: ID_B, due_at: "2026-11-05" },
  complete_follow_up: { id: ID_A, status: "done" },
  log_interaction: { source: "external", source_ref: ID_B, kind: "call", content: "hẹn tuần sau" },
};

const dossier = (id: string, name: string, phone = ""): ScaDossier => ({
  id,
  displayName: name,
  sourceText: name,
  createdAt: "2026-10-21T00:00:00Z",
  fields: phone ? [{ key: "phone", value: phone, kind: "fact", excerpt: "" }] : [],
});
const people = [dossier(ID_A, "Thầy Cần", "0859909294"), dossier(ID_B, "Thầy Cần")];
const byId = (id: string) => people.find((item) => item.id === id);

test("every tool has a unique name, a description and an object schema", () => {
  const tools = scaAgentTools();
  assert.equal(new Set(tools.map((tool) => tool.name)).size, tools.length);
  assert.equal(tools.length, SCA_READ_TOOLS.length + SCA_AGENT_WRITE_TOOLS.length);
  for (const tool of tools) {
    assert.ok(tool.description.length > 10, tool.name);
    assert.equal(tool.parameters.type, "object", tool.name);
    // Gemini rejects JSON Schema keywords outside its subset.
    assert.doesNotMatch(JSON.stringify(tool.parameters), /\$schema|additionalProperties|propertyNames|anyOf/, tool.name);
  }
  assert.ok(isScaReadTool("search_people") && !isScaReadTool("update_smart_profile"));
  assert.ok(isScaAgentWriteTool("update_smart_profile") && !isScaAgentWriteTool("scan_duplicates"));
});

test("the way the agent is told to call each write tool passes the executor's schema", () => {
  for (const name of SCA_AGENT_WRITE_TOOLS) {
    const parsed = SCA_TOOL_SCHEMAS[name].safeParse(SAMPLE_ARGS[name]);
    assert.ok(parsed.success, `${name}: ${parsed.success ? "" : parsed.error.message}`);
  }
});

test("card previews name real people and never show an id", () => {
  for (const name of SCA_AGENT_WRITE_TOOLS) {
    const proposal: ScaAgentProposal = { tool: name, args: SAMPLE_ARGS[name], preview: "" };
    const preview = proposalPreview(proposal, byId);
    assert.ok(preview.length > 5, name);
    assert.doesNotMatch(preview, UUID, `${name}: ${preview}`);
  }
  const update = proposalPreview({ tool: "update_smart_profile", args: SAMPLE_ARGS.update_smart_profile, preview: "" }, byId);
  assert.match(update, /Thầy Cần \(0859909294\)/);
  assert.match(update, /Lý Thanh Cần/);
  const merge = proposalPreview({ tool: "merge_smart_profiles", args: SAMPLE_ARGS.merge_smart_profiles, preview: "" }, byId);
  assert.equal(merge, "Gộp Thầy Cần vào Thầy Cần (0859909294) (hồ sơ gộp vào được cất vào lưu trữ)");
});

test("the assistant only finds duplicates in Smart, never in Sources", () => {
  const names = scaAgentTools().map((tool) => tool.name);
  assert.ok(names.includes("find_smart_duplicates") && names.includes("merge_smart_profiles"));
  for (const name of ["scan_source_duplicates", "resolve_duplicate", "ignore_duplicate"]) {
    assert.ok(!names.includes(name), name);
  }
});
