export type ChatTurn = { role: "user" | "assistant"; content: string };

/** Turns the model sees before the current question (3 exchanges). */
export const CHAT_HISTORY_TURNS = 6;
const TURN_MAX = 900;
/** A question this short ("2 người đó có trùng ko") only makes sense with the one before it. */
const SHORT_FOLLOW_UP_WORDS = 8;

/**
 * Recent turns for the model: oldest first, each cut to fit, never starting with the assistant and never two
 * of the same role in a row (Anthropic rejects both), and always ending on the assistant so the current question follows.
 */
export function trimChatHistory(turns: ChatTurn[]): ChatTurn[] {
  const merged: ChatTurn[] = [];
  for (const turn of turns.slice(-CHAT_HISTORY_TURNS)) {
    const content = turn.content.replace(/\s+/g, " ").trim().slice(0, TURN_MAX);
    if (!content) continue;
    const last = merged[merged.length - 1];
    if (last?.role === turn.role) last.content = `${last.content}\n${content}`.slice(0, TURN_MAX);
    else merged.push({ role: turn.role, content });
  }
  while (merged.length > 0 && merged[0]!.role !== "user") merged.shift();
  while (merged.length > 0 && merged[merged.length - 1]!.role !== "assistant") merged.pop();
  return merged;
}

/** Text used to find people for a short follow-up: the previous user question plus this one. */
export function retrievalQuestion(question: string, history: ChatTurn[]): string {
  const words = question.trim().split(/\s+/).filter(Boolean).length;
  if (words > SHORT_FOLLOW_UP_WORDS) return question;
  const previous = [...history].reverse().find((turn) => turn.role === "user");
  return previous ? `${previous.content} ${question}` : question;
}
