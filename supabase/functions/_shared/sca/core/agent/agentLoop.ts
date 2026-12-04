import type { AgentMessage, ChatTool, ToolCall, ToolChatResult } from "../../vendor/chatToolTypes.ts";

/**
 * The agent loop with its side effects injected, so it can be tested with a fake model:
 * ask the model → run the tools it called → send the results back → repeat until it answers in text.
 */

export const SCA_AGENT_MAX_STEPS = 6;
const TOOL_RESULT_MAX = 6000;

export type AgentLoopDeps = {
  callModel: (messages: AgentMessage[], tools: ChatTool[]) => Promise<ToolChatResult>;
  /** Runs one tool call and returns what the model should read back. Never throws. */
  runTool: (call: ToolCall) => Promise<string>;
};

export type AgentLoopResult = {
  text: string;
  /** Tool names in call order, for the turn summary and logs. */
  calls: string[];
  inputTokens: number;
  outputTokens: number;
  /** True when the step budget ran out before the model answered. */
  exhausted: boolean;
};

export async function runAgentLoop(
  start: AgentMessage[],
  tools: ChatTool[],
  deps: AgentLoopDeps,
  maxSteps = SCA_AGENT_MAX_STEPS,
): Promise<AgentLoopResult> {
  const messages = [...start];
  const calls: string[] = [];
  let inputTokens = 0;
  let outputTokens = 0;
  for (let step = 0; step < maxSteps; step++) {
    // Last step: no tools offered, so the model has to wrap up in words.
    const offered = step === maxSteps - 1 ? [] : tools;
    const result = await deps.callModel(messages, offered);
    inputTokens += result.inputTokens ?? 0;
    outputTokens += result.outputTokens ?? 0;
    if (result.toolCalls.length === 0) {
      return { text: result.text, calls, inputTokens, outputTokens, exhausted: false };
    }
    // Calls with no tools on offer are ignored; whatever text came with them is the answer.
    if (offered.length === 0) return { text: result.text, calls, inputTokens, outputTokens, exhausted: true };
    messages.push({ role: "assistant", content: result.text, toolCalls: result.toolCalls });
    for (const call of result.toolCalls) {
      calls.push(call.name);
      const content = (await deps.runTool(call)).slice(0, TOOL_RESULT_MAX);
      messages.push({ role: "tool", toolCallId: call.id, name: call.name, content });
    }
  }
  return { text: "", calls, inputTokens, outputTokens, exhausted: true };
}
