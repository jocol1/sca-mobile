import assert from "node:assert/strict";
import { test } from "node:test";
import type { AgentMessage, ChatTool, ToolChatResult } from "../../vendor/chatToolTypes";
import { runAgentLoop } from "./agentLoop";

const tools: ChatTool[] = [{ name: "search_people", description: "", parameters: {} }];

function scripted(replies: ToolChatResult[]) {
  const seen: { messages: AgentMessage[]; tools: ChatTool[] }[] = [];
  return {
    seen,
    callModel: async (messages: AgentMessage[], offered: ChatTool[]) => {
      seen.push({ messages: [...messages], tools: offered });
      return replies.shift() ?? { text: "hết", toolCalls: [] };
    },
  };
}

test("runs the tools the model asks for, sends results back, and stops on a text answer", async () => {
  const model = scripted([
    { text: "", toolCalls: [{ id: "c1", name: "search_people", arguments: { query: "Cần" } }], inputTokens: 10, outputTokens: 2 },
    { text: "Em đã đề xuất cập nhật.", toolCalls: [], inputTokens: 20, outputTokens: 5 },
  ]);
  const ran: string[] = [];
  const out = await runAgentLoop([{ role: "user", content: "thêm thông tin thầy Cần" }], tools, {
    callModel: model.callModel,
    runTool: async (call) => {
      ran.push(call.name);
      return '{"smart":[{"dossier_id":"d1"}]}';
    },
  });
  assert.equal(out.text, "Em đã đề xuất cập nhật.");
  assert.deepEqual(out.calls, ["search_people"]);
  assert.deepEqual(ran, ["search_people"]);
  assert.equal(out.inputTokens, 30);
  assert.equal(out.outputTokens, 7);
  const second = model.seen[1]!.messages;
  assert.equal(second.at(-2)?.role, "assistant");
  assert.deepEqual(second.at(-1), { role: "tool", toolCallId: "c1", name: "search_people", content: '{"smart":[{"dossier_id":"d1"}]}' });
});

test("the last step offers no tools so the model must answer; a model that never stops is cut off", async () => {
  const looping: ToolChatResult = { text: "", toolCalls: [{ id: "c", name: "search_people", arguments: {} }] };
  const model = scripted([looping, looping, looping]);
  const out = await runAgentLoop([{ role: "user", content: "x" }], tools, { callModel: model.callModel, runTool: async () => "{}" }, 3);
  assert.equal(model.seen.length, 3);
  assert.deepEqual(model.seen[2]!.tools, []);
  assert.equal(out.exhausted, true);
  assert.equal(out.calls.length, 2);
});
