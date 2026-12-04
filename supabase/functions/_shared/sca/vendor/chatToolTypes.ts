/** Tool-loop types. Copied from smart-contact-ai/core/ai/adapters/types.ts; provider fetch stays out (T1.1). */

export type ChatTool = { name: string; description: string; parameters: Record<string, unknown> };

export type ToolCall = { id: string; name: string; arguments: Record<string, unknown>; raw?: unknown };

export type AgentMessage =
  | { role: "system"; content: string }
  | { role: "user"; content: string }
  | { role: "assistant"; content: string; toolCalls?: ToolCall[] }
  | { role: "tool"; toolCallId: string; name: string; content: string };

export type ToolChatResult = {
  text: string;
  toolCalls: ToolCall[];
  inputTokens?: number;
  outputTokens?: number;
};
