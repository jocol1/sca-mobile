/**
 * Input of one SCA assistant turn. The agent itself lives in server/agent/runAgent.ts:
 * it looks things up with tools and turns every change into a card the user confirms.
 */
export type ScaAgentPlace = "smart" | "source" | "chat";

export type ScaAgentTurn = { role: "user" | "assistant"; text: string; summary?: string };

export const SCA_AGENT_TURNS_MAX = 8;
export const SCA_AGENT_MESSAGE_MAX = 8000;
const TURN_TEXT_MAX = 1200;
const SUMMARY_MAX = 1500;

export function parseAgentInput(body: unknown): { message: string; place: ScaAgentPlace; history: ScaAgentTurn[] } {
  const input = (body ?? {}) as { message?: unknown; place?: unknown; history?: unknown };
  const message = typeof input.message === "string" ? input.message.trim() : "";
  if (!message) throw new Error("Nhập câu hỏi cho trợ lý.");
  if (message.length > SCA_AGENT_MESSAGE_MAX) throw new Error("Tin nhắn quá dài.");
  const place: ScaAgentPlace = input.place === "source" || input.place === "chat" ? input.place : "smart";
  const raw = Array.isArray(input.history) ? input.history : [];
  const history = raw
    .filter(
      (turn): turn is ScaAgentTurn =>
        Boolean(turn) && (turn.role === "user" || turn.role === "assistant") && typeof turn.text === "string",
    )
    .slice(-SCA_AGENT_TURNS_MAX)
    .map((turn) => ({
      role: turn.role,
      text: turn.text.slice(0, TURN_TEXT_MAX),
      summary: typeof turn.summary === "string" ? turn.summary.slice(0, SUMMARY_MAX) : undefined,
    }));
  return { message, place, history };
}
