import type { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";
import { dispatchChat } from "../../_shared/ai.ts";
import { runStage } from "../../_shared/ai.ts";
import {
  compactDossierCard,
  parseOpportunityAnswer,
  SCA_OPPORTUNITY_PROMPT,
  type ScaOpportunityTurn,
} from "../../_shared/sca/core/opportunity.ts";
import type { ScaDossier } from "../../_shared/sca/types.ts";
import { requireSmartContactChatStage } from "../../_shared/ai.ts";

export type ScaOpportunityResult = { reply: string; people: { dossier: ScaDossier; reason: string }[] };

/**
 * One turn of the opportunity conversation: the model sees every dossier card plus the recent turns,
 * picks people with evidence and says why — or says nobody fits. No keyword guessing.
 */
export async function answerOpportunity(
  admin: SupabaseClient,
  userId: string,
  dossiers: ScaDossier[],
  query: string,
  history: ScaOpportunityTurn[],
): Promise<ScaOpportunityResult> {
  if (dossiers.length === 0) {
    return { reply: "Bạn chưa có hồ sơ nào trong Liên hệ SCA để tìm cơ hội.", people: [] };
  }
  const stage = await requireSmartContactChatStage(admin);
  const generated = await runStage(
    admin,
    stage,
    async (model, signal) => {
      const messages = [
        { role: "system" as const, content: `${SCA_OPPORTUNITY_PROMPT}\n\nDanh sách hồ sơ:\n${dossiers.map(compactDossierCard).join("\n")}` },
        ...history,
        { role: "user" as const, content: query },
      ];
      const chat = await dispatchChat(model, messages, { json: true, maxTokens: 1200, signal });
      return { value: chat.text, inputTokens: chat.inputTokens, outputTokens: chat.outputTokens };
    },
    { promptForHash: `sca-opportunity:${history.length}:${query}`, userId },
  );
  const byId = new Map(dossiers.map((item) => [item.id, item]));
  const answer = parseOpportunityAnswer(generated.value, new Set(byId.keys()));
  if (!answer.reply && answer.picks.length === 0) throw new Error("AI chưa trả lời được. Thử hỏi lại.");
  return {
    reply: answer.reply,
    people: answer.picks.map((pick) => ({ dossier: byId.get(pick.id)!, reason: pick.reason })),
  };
}
